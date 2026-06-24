import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  useWindowDimensions,
  RefreshControl,
  Alert,
  Modal,
  TextInput,
  Animated,
  Image,
  Platform,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/FontAwesome6';
import BottomNav from './components/BottomNav';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from './contexts/ThemeContext';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Supabase configuration
const SUPABASE_URL = 'https://balpwwwsmekiwtznuqnd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_MXWTSjd8S8no2SgVip5RPw_DNhJsk6e';

// Cache keys
const CACHE_KEYS = {
  INVOICES: '@cache:invoices',
};

type Invoice = {
  id: string;
  invoice_number: string;
  client_name: string;
  client_email?: string;
  client_phone?: string;
  client_address?: string;
  issue_date: string;
  due_date: string;
  total: number;
  status: string;
  created_at: string;
};

// GLOBAL CACHE - persists across component remounts
let globalInvoices: Invoice[] = [];
let globalCacheLoaded = false;
let isFetchingInProgress = false;
let lastFetchTime = 0;
const FETCH_DEBOUNCE_MS = 5000;

// Theme-aware Shimmer Component
const ShimmerWave = ({ width, height, style, isDark }: { width: number | string; height: number; style?: any; isDark: boolean }) => {
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 1,
        duration: 1200,
        useNativeDriver: true,
      })
    ).start();
  }, []);

  const translateX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-200, 200],
  });

  const shimmerColor = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)';
  const baseColor = isDark ? '#1a1c21' : '#E5E5E5';

  return (
    <View style={[{ width, height, backgroundColor: baseColor, borderRadius: 7, overflow: 'hidden' }, style]}>
      <Animated.View
        style={{
          width: '100%',
          height: '100%',
          backgroundColor: shimmerColor,
          transform: [{ translateX }],
        }}
      />
    </View>
  );
};

const ShimmerStatsCard = ({ isDark }: { isDark: boolean }) => (
  <View style={[styles.statCard, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5' }]}>
    <ShimmerWave width={40} height={40} isDark={isDark} />
    <View>
      <ShimmerWave width={60} height={16} style={{ marginBottom: 4 }} isDark={isDark} />
      <ShimmerWave width={80} height={10} isDark={isDark} />
    </View>
  </View>
);

const ShimmerInvoiceCard = ({ isDark }: { isDark: boolean }) => (
  <View style={[styles.invoiceCard, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5' }]}>
    <View style={styles.invoiceHeader}>
      <View style={styles.invoiceNumberContainer}>
        <ShimmerWave width={16} height={12} isDark={isDark} />
        <ShimmerWave width={120} height={14} isDark={isDark} />
        <ShimmerWave width={70} height={12} isDark={isDark} />
      </View>
      <ShimmerWave width={80} height={20} isDark={isDark} />
    </View>
    <View style={styles.invoiceClient}>
      <ShimmerWave width={14} height={12} isDark={isDark} />
      <ShimmerWave width={150} height={14} isDark={isDark} />
    </View>
    <View style={styles.invoiceFooter}>
      <View style={styles.invoiceDates}>
        <ShimmerWave width={10} height={10} isDark={isDark} />
        <ShimmerWave width={60} height={10} isDark={isDark} />
        <ShimmerWave width={10} height={10} isDark={isDark} style={{ marginLeft: 6 }} />
        <ShimmerWave width={60} height={10} isDark={isDark} />
      </View>
      <ShimmerWave width={100} height={16} isDark={isDark} />
    </View>
  </View>
);

export default function InvoicesScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  
  const [invoices, setInvoices] = useState<Invoice[]>(globalInvoices);
  const [loading, setLoading] = useState(!globalCacheLoaded);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);
  const [networkAlertType, setNetworkAlertType] = useState<'error' | 'success'>('error');
  const networkAlertAnim = useRef(new Animated.Value(0)).current;

  const formatCurrency = (amount: number) => `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2 })}`;
  const formatDate = (dateString: string) => new Date(dateString).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });

  const getStatusStyle = (status: string) => {
    const s = status.toLowerCase();
    if (s === 'paid') return { color: colors.success, bg: `${colors.success}15`, border: colors.success };
    if (s === 'pending') return { color: colors.warning, bg: `${colors.warning}15`, border: colors.warning };
    if (s === 'overdue') return { color: colors.error, bg: `${colors.error}15`, border: colors.error };
    if (s === 'draft') return { color: colors.textMuted, bg: `${colors.textMuted}15`, border: colors.border };
    return { color: colors.textMuted, bg: 'transparent', border: colors.border };
  };

  // Sort invoices by created_at (newest first)
  const sortedInvoices = useMemo(() => 
    [...invoices].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
  [invoices]);

  const stats = {
    total: invoices.length,
    paid: invoices.filter(i => i.status === 'paid').length,
    pending: invoices.filter(i => i.status === 'pending').length,
    overdue: invoices.filter(i => i.status === 'overdue').length,
  };

  // ============ CACHE FUNCTIONS ============
  
  const loadFromStorage = async () => {
    try {
      const invoicesCache = await AsyncStorage.getItem(CACHE_KEYS.INVOICES);
      
      if (invoicesCache) {
        globalInvoices = JSON.parse(invoicesCache);
        setInvoices(globalInvoices);
        globalCacheLoaded = true;
        setLoading(false);
        console.log('✅ Loaded invoices from storage');
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error loading from storage:', error);
      return false;
    }
  };

  const saveToStorage = async (invoicesData: Invoice[]) => {
    try {
      await AsyncStorage.setItem(CACHE_KEYS.INVOICES, JSON.stringify(invoicesData));
      globalInvoices = invoicesData;
      setInvoices(invoicesData);
      console.log('💾 Invoices saved to storage');
    } catch (error) {
      console.error('Error saving to storage:', error);
    }
  };

  const backgroundFetch = async () => {
    if (isFetchingInProgress) {
      console.log('⏳ Fetch already in progress, skipping');
      return;
    }
    
    const now = Date.now();
    if (now - lastFetchTime < FETCH_DEBOUNCE_MS) {
      console.log('⏳ Skipping fetch - too soon (debounced)');
      return;
    }
    
    try {
      const networkState = await NetInfo.fetch();
      if (!networkState.isConnected) {
        console.log('📡 No network, skipping fetch');
        return;
      }
      
      isFetchingInProgress = true;
      lastFetchTime = now;
      console.log('🌐 Fetching invoices from Supabase...');
      
      const response = await fetch(`${SUPABASE_URL}/rest/v1/invoices?select=*&order=created_at.desc&limit=100`, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
      });
      
      if (response.ok) {
        const newInvoices = await response.json();
        await saveToStorage(newInvoices || []);
        console.log('✅ Background invoices fetch complete');
      }
    } catch (error) {
      console.error('Background fetch error:', error);
    } finally {
      isFetchingInProgress = false;
    }
  };

  const initialize = async () => {
    if (globalCacheLoaded) {
      console.log('✅ Using existing global cache for invoices');
      setLoading(false);
      const now = Date.now();
      if (now - lastFetchTime > 30000) {
        backgroundFetch();
      }
      return;
    }
    
    console.log('🚀 First time loading invoices...');
    const hasCache = await loadFromStorage();
    
    if (hasCache) {
      setLoading(false);
      backgroundFetch();
    } else {
      setLoading(true);
      await backgroundFetch();
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      setRefreshing(false);
      return;
    }
    
    setRefreshing(true);
    isFetchingInProgress = false;
    await backgroundFetch();
    setRefreshing(false);
    showNetworkMessage('success');
  };

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      const newIsConnected = state.isConnected;
      if (newIsConnected !== isConnected) {
        if (!newIsConnected) {
          showNetworkMessage('error');
        } else {
          showNetworkMessage('success');
          backgroundFetch();
        }
      }
      setIsConnected(newIsConnected);
    });
    return () => unsubscribe();
  }, [isConnected]);

  const showNetworkMessage = (type: 'error' | 'success') => {
    setShowNetworkAlert(true);
    setNetworkAlertType(type);
    Animated.timing(networkAlertAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    if (type === 'success') setTimeout(() => hideNetworkMessage(), 3000);
  };

  const hideNetworkMessage = () => {
    Animated.timing(networkAlertAnim, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => setShowNetworkAlert(false));
  };

  useEffect(() => {
    initialize();
  }, []);

  useFocusEffect(
    useCallback(() => {
      console.log('📍 Invoices focused');
      setInvoices(globalInvoices);
      backgroundFetch();
      return () => {};
    }, [])
  );

  const handleDelete = async (invoice: Invoice) => {
    Alert.alert(
      'Delete Invoice',
      `Are you sure you want to delete invoice ${invoice.invoice_number}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await fetch(`${SUPABASE_URL}/rest/v1/invoices?id=eq.${invoice.id}`, {
                method: 'DELETE',
                headers: {
                  'apikey': SUPABASE_KEY,
                  'Authorization': `Bearer ${SUPABASE_KEY}`,
                },
              });
              if (response.ok) {
                const updatedInvoices = globalInvoices.filter(i => i.id !== invoice.id);
                await saveToStorage(updatedInvoices);
                Alert.alert('Success', 'Invoice deleted successfully');
              } else {
                throw new Error('Delete failed');
              }
            } catch (error) {
              Alert.alert('Error', 'Failed to delete invoice');
            }
          }
        }
      ]
    );
  };

  const getFilteredInvoices = () => {
    let filtered = sortedInvoices;
    
    if (statusFilter !== 'all') {
      filtered = filtered.filter(invoice => invoice.status.toLowerCase() === statusFilter);
    }
    
    if (searchQuery) {
      filtered = filtered.filter(invoice =>
        invoice.invoice_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
        invoice.client_name.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }
    
    return filtered;
  };

  const filteredInvoices = getFilteredInvoices();

  const navigateToDetail = (invoice: Invoice) => {
    router.push({ pathname: '/invoice-detail', params: { id: invoice.id } });
  };

  const renderNetworkAlert = () => {
    if (!showNetworkAlert) return null;
    const isError = networkAlertType === 'error';
    const iconColor = isError ? colors.error : colors.success;
    const iconName = isError ? 'wifi-slash' : 'wifi';
    const title = isError ? 'No Network Connection' : 'Connection Restored';
    const message = isError ? 'Showing cached data' : 'Syncing with server...';
    return (
      <Animated.View style={[styles.networkAlert, { backgroundColor: `${iconColor}15`, borderColor: `${iconColor}30`, opacity: networkAlertAnim, transform: [{ translateY: networkAlertAnim.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }] }]}>
        <View style={styles.networkAlertContent}>
          <View style={[styles.networkAlertIcon, { backgroundColor: `${iconColor}20` }]}><Icon name={iconName} size={16} color={iconColor} /></View>
          <View style={styles.networkAlertText}><Text style={[styles.networkAlertTitle, { color: iconColor, fontFamily: 'Orbitron-Bold' }]}>{title}</Text><Text style={[styles.networkAlertMessage, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{message}</Text></View>
          <TouchableOpacity onPress={hideNetworkMessage} style={[styles.networkAlertClose, { backgroundColor: `${iconColor}20` }]}><Icon name="xmark" size={14} color={iconColor} /></TouchableOpacity>
        </View>
      </Animated.View>
    );
  };

  const renderHeader = () => (
    <View style={[styles.header, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
      <View style={styles.headerContent}>
        <TouchableOpacity onPress={() => router.back()} style={[styles.backButton, { backgroundColor: `${colors.text}10` }]}>
          <Icon name="arrow-left" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Invoices</Text>
        <TouchableOpacity 
          style={[styles.newInvoiceButton, { backgroundColor: colors.primary || (isDark ? '#FFFFFF' : '#1F2937') }]} 
          onPress={() => router.push('/create-options')}
        >
          <Icon name="plus" size={16} color={isDark ? '#1F2937' : '#FFFFFF'} />
          <Text style={[styles.newInvoiceButtonText, { fontFamily: 'Orbitron-Bold', color: isDark ? '#1F2937' : '#FFFFFF' }]}>New Invoice</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderSearchBar = () => (
    <View style={[styles.searchContainer, { backgroundColor: colors.background }]}>
      <View style={[styles.searchInputContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Icon name="search" size={16} color={colors.textMuted} style={styles.searchIcon} />
        <TextInput 
          style={[styles.searchInput, { color: colors.text, fontFamily: 'Orbitron-Regular' }]} 
          placeholder="Search by number or client..." 
          placeholderTextColor={colors.textMuted} 
          value={searchQuery} 
          onChangeText={setSearchQuery} 
        />
        {searchQuery.length > 0 && <TouchableOpacity onPress={() => setSearchQuery('')}><Icon name="times" size={16} color={colors.textMuted} /></TouchableOpacity>}
      </View>
    </View>
  );

  const renderStats = () => (
    <View style={styles.statsGrid}>
      {loading && invoices.length === 0 ? (
        <>
          <ShimmerStatsCard isDark={isDark} />
          <ShimmerStatsCard isDark={isDark} />
          <ShimmerStatsCard isDark={isDark} />
          <ShimmerStatsCard isDark={isDark} />
        </>
      ) : (
        <>
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border, position: 'relative', overflow: 'hidden' }, !isDark && styles.lightShadow]}>
            <Icon name="file-invoice" size={20} color={colors.text} />
            <View>
              <Text style={[styles.statNumber, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{stats.total}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Total</Text>
            </View>
            <View style={styles.statWatermark}>
              <Icon name="file-invoice" size={32} color={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'} />
            </View>
          </View>
          
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border, position: 'relative', overflow: 'hidden' }, !isDark && styles.lightShadow]}>
            <Icon name="check-circle" size={20} color={colors.success} />
            <View>
              <Text style={[styles.statNumber, { color: colors.success, fontFamily: 'Orbitron-Bold' }]}>{stats.paid}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Paid</Text>
            </View>
            <View style={styles.statWatermark}>
              <Icon name="check-circle" size={32} color={isDark ? 'rgba(16,185,129,0.08)' : 'rgba(16,185,129,0.06)'} />
            </View>
          </View>
          
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border, position: 'relative', overflow: 'hidden' }, !isDark && styles.lightShadow]}>
            <Icon name="clock" size={20} color={colors.warning} />
            <View>
              <Text style={[styles.statNumber, { color: colors.warning, fontFamily: 'Orbitron-Bold' }]}>{stats.pending}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Pending</Text>
            </View>
            <View style={styles.statWatermark}>
              <Icon name="clock" size={32} color={isDark ? 'rgba(245,158,11,0.08)' : 'rgba(245,158,11,0.06)'} />
            </View>
          </View>
          
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border, position: 'relative', overflow: 'hidden' }, !isDark && styles.lightShadow]}>
            <Icon name="triangle-exclamation" size={20} color={colors.error} />
            <View>
              <Text style={[styles.statNumber, { color: colors.error, fontFamily: 'Orbitron-Bold' }]}>{stats.overdue}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Overdue</Text>
            </View>
            <View style={styles.statWatermark}>
              <Icon name="triangle-exclamation" size={32} color={isDark ? 'rgba(239,68,68,0.08)' : 'rgba(239,68,68,0.06)'} />
            </View>
          </View>
        </>
      )}
    </View>
  );

  const renderFilterTabs = () => (
    <View style={styles.filterContainer}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
        <TouchableOpacity 
          onPress={() => setStatusFilter('all')} 
          style={[
            styles.filterTab, 
            { backgroundColor: colors.card, borderColor: colors.border },
            statusFilter === 'all' && { backgroundColor: colors.text, borderColor: colors.text },
            !isDark && styles.lightShadow,
          ]}
        >
          <Text style={[styles.filterText, { fontFamily: 'Orbitron-SemiBold', color: statusFilter === 'all' ? colors.background : colors.textMuted }]}>ALL</Text>
          <View style={[styles.filterBadge, statusFilter === 'all' ? { backgroundColor: colors.background === '#000000' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.1)' } : { backgroundColor: `${colors.textMuted}20` }]}>
            <Text style={[styles.filterBadgeText, { fontFamily: 'Orbitron-SemiBold', color: statusFilter === 'all' ? colors.text : colors.textMuted }]}>{stats.total}</Text>
          </View>
        </TouchableOpacity>
        
        <TouchableOpacity 
          onPress={() => setStatusFilter('paid')} 
          style={[
            styles.filterTab, 
            { backgroundColor: colors.card, borderColor: colors.border },
            statusFilter === 'paid' && { backgroundColor: colors.text, borderColor: colors.text },
            !isDark && styles.lightShadow,
          ]}
        >
          <Text style={[styles.filterText, { fontFamily: 'Orbitron-SemiBold', color: statusFilter === 'paid' ? colors.background : colors.textMuted }]}>PAID</Text>
          <View style={[styles.filterBadge, statusFilter === 'paid' ? { backgroundColor: colors.background === '#000000' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.1)' } : { backgroundColor: `${colors.textMuted}20` }]}>
            <Text style={[styles.filterBadgeText, { fontFamily: 'Orbitron-SemiBold', color: statusFilter === 'paid' ? colors.text : colors.textMuted }]}>{stats.paid}</Text>
          </View>
        </TouchableOpacity>
        
        <TouchableOpacity 
          onPress={() => setStatusFilter('pending')} 
          style={[
            styles.filterTab, 
            { backgroundColor: colors.card, borderColor: colors.border },
            statusFilter === 'pending' && { backgroundColor: colors.text, borderColor: colors.text },
            !isDark && styles.lightShadow,
          ]}
        >
          <Text style={[styles.filterText, { fontFamily: 'Orbitron-SemiBold', color: statusFilter === 'pending' ? colors.background : colors.textMuted }]}>PENDING</Text>
          <View style={[styles.filterBadge, statusFilter === 'pending' ? { backgroundColor: colors.background === '#000000' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.1)' } : { backgroundColor: `${colors.textMuted}20` }]}>
            <Text style={[styles.filterBadgeText, { fontFamily: 'Orbitron-SemiBold', color: statusFilter === 'pending' ? colors.text : colors.textMuted }]}>{stats.pending}</Text>
          </View>
        </TouchableOpacity>
        
        <TouchableOpacity 
          onPress={() => setStatusFilter('overdue')} 
          style={[
            styles.filterTab, 
            { backgroundColor: colors.card, borderColor: colors.border },
            statusFilter === 'overdue' && { backgroundColor: colors.text, borderColor: colors.text },
            !isDark && styles.lightShadow,
          ]}
        >
          <Text style={[styles.filterText, { fontFamily: 'Orbitron-SemiBold', color: statusFilter === 'overdue' ? colors.background : colors.textMuted }]}>OVERDUE</Text>
          <View style={[styles.filterBadge, statusFilter === 'overdue' ? { backgroundColor: colors.background === '#000000' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.1)' } : { backgroundColor: `${colors.textMuted}20` }]}>
            <Text style={[styles.filterBadgeText, { fontFamily: 'Orbitron-SemiBold', color: statusFilter === 'overdue' ? colors.text : colors.textMuted }]}>{stats.overdue}</Text>
          </View>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );

  const renderInvoiceCard = (invoice: Invoice) => {
    const statusStyle = getStatusStyle(invoice.status);
    const isOverdue = invoice.status === 'overdue';
    const dueDate = formatDate(invoice.due_date);
    const issueDate = formatDate(invoice.issue_date);

    return (
      <TouchableOpacity 
        key={invoice.id} 
        style={[styles.invoiceCard, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && styles.lightShadow]} 
        activeOpacity={0.7} 
        onPress={() => navigateToDetail(invoice)}
      >
        <View style={styles.invoiceWatermark}>
          <Text style={[styles.invoiceWatermarkText, { color: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)', fontFamily: 'Orbitron-Black' }]}>INV</Text>
        </View>
        
        <View style={styles.invoiceHeader}>
          <View style={styles.invoiceNumberContainer}>
            <Icon name="hashtag" size={12} color={colors.textMuted} />
            <Text style={[styles.invoiceNumber, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{invoice.invoice_number}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg, borderColor: statusStyle.border }]}>
            <Text style={[styles.statusText, { color: statusStyle.color, fontFamily: 'Orbitron-SemiBold' }]}>{invoice.status.toUpperCase()}</Text>
          </View>
        </View>
        
        <View style={styles.invoiceClient}>
          <Icon name="building" size={12} color={colors.textMuted} />
          <Text style={[styles.invoiceClientText, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{invoice.client_name}</Text>
        </View>
        
        <View style={styles.invoiceFooter}>
          <View style={styles.invoiceDates}>
            <Icon name="calendar" size={10} color={colors.textMuted} />
            <Text style={[styles.invoiceDateText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{issueDate}</Text>
            <Icon name="clock" size={10} color={isOverdue ? colors.error : colors.textMuted} style={{ marginLeft: 6 }} />
            <Text style={[styles.invoiceDateText, { color: isOverdue ? colors.error : colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Due: {dueDate}</Text>
          </View>
          <Text style={[styles.invoiceAmount, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(invoice.total)}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const showShimmer = loading && invoices.length === 0;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      {renderNetworkAlert()}
      {renderHeader()}
      
      <ScrollView 
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 80 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.text} />}
      >
        {renderSearchBar()}
        {renderStats()}
        
        <View style={styles.separatorContainer}>
          <View style={[styles.separatorLine, { backgroundColor: colors.border }]} />
          <Text style={[styles.separatorText, { backgroundColor: colors.background, color: colors.textMuted, fontFamily: 'Orbitron-SemiBold' }]}>INVOICES</Text>
          <View style={[styles.separatorLine, { backgroundColor: colors.border }]} />
        </View>
        
        {renderFilterTabs()}
        
        {showShimmer ? (
          <>
            <ShimmerInvoiceCard isDark={isDark} />
            <ShimmerInvoiceCard isDark={isDark} />
            <ShimmerInvoiceCard isDark={isDark} />
            <ShimmerInvoiceCard isDark={isDark} />
          </>
        ) : filteredInvoices.length === 0 ? (
          <View style={[styles.emptyState, { backgroundColor: colors.cardSecondary, borderColor: colors.border }, !isDark && styles.lightShadow]}>
            <Icon name="file-invoice" size={50} color={colors.textMuted} />
            <Text style={[styles.emptyStateText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
              {searchQuery ? 'No invoices found' : 'No invoices yet'}
            </Text>
            {!searchQuery && (
              <TouchableOpacity 
                style={[styles.createButton, { backgroundColor: colors.primary || colors.text }]}
                onPress={() => router.push('/create-options')}
              >
                <Text style={[styles.createButtonText, { fontFamily: 'Orbitron-Bold', color: '#FFFFFF' }]}>Create Invoice</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          filteredInvoices.map(invoice => renderInvoiceCard(invoice))
        )}
      </ScrollView>
      
      <BottomNav />

      {/* Detail Modal */}
      <Modal visible={showModal} transparent animationType="fade" onRequestClose={() => setShowModal(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowModal(false)}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && styles.lightShadow]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Invoice Details</Text>
              <TouchableOpacity onPress={() => setShowModal(false)}>
                <Icon name="times" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            
            {selectedInvoice && (
              <View style={styles.modalBody}>
                <View style={styles.modalStatus}>
                  <View style={[styles.modalStatusBadge, { backgroundColor: getStatusStyle(selectedInvoice.status).bg }]}>
                    <Text style={[styles.modalStatusText, { color: getStatusStyle(selectedInvoice.status).color, fontFamily: 'Orbitron-SemiBold' }]}>
                      {selectedInvoice.status.toUpperCase()}
                    </Text>
                  </View>
                </View>
                
                <Text style={[styles.modalNumber, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
                  {selectedInvoice.invoice_number}
                </Text>
                
                <View style={styles.modalInfoRow}>
                  <Text style={[styles.modalInfoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Client:</Text>
                  <Text style={[styles.modalInfoValue, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{selectedInvoice.client_name}</Text>
                </View>
                
                <View style={styles.modalInfoRow}>
                  <Text style={[styles.modalInfoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Email:</Text>
                  <Text style={[styles.modalInfoValue, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{selectedInvoice.client_email || '—'}</Text>
                </View>
                
                <View style={styles.modalInfoRow}>
                  <Text style={[styles.modalInfoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Issue Date:</Text>
                  <Text style={[styles.modalInfoValue, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{formatDate(selectedInvoice.issue_date)}</Text>
                </View>
                
                <View style={styles.modalInfoRow}>
                  <Text style={[styles.modalInfoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Due Date:</Text>
                  <Text style={[styles.modalInfoValue, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{formatDate(selectedInvoice.due_date)}</Text>
                </View>
                
                <View style={[styles.modalAmountContainer, { backgroundColor: colors.cardSecondary }]}>
                  <Text style={[styles.modalAmountLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Total Amount</Text>
                  <Text style={[styles.modalAmount, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(selectedInvoice.total)}</Text>
                </View>
                
                <View style={styles.modalActions}>
                  <TouchableOpacity style={[styles.modalButton, { backgroundColor: `${colors.text}15` }]} onPress={() => {
                    setShowModal(false);
                    navigateToDetail(selectedInvoice);
                  }}>
                    <Icon name="eye" size={16} color={colors.text} />
                    <Text style={[styles.modalButtonText, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>View Details</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.modalButton, { backgroundColor: `${colors.error}15` }]} onPress={() => {
                    setShowModal(false);
                    handleDelete(selectedInvoice);
                  }}>
                    <Icon name="trash" size={16} color={colors.error} />
                    <Text style={[styles.modalButtonText, { color: colors.error, fontFamily: 'Orbitron-Medium' }]}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  
  // Light theme shadow
  lightShadow: {
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  
  // Network Alert
  networkAlert: { marginHorizontal: 16, marginTop: 12, borderRadius: 7, borderWidth: 1, overflow: 'hidden' },
  networkAlertContent: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  networkAlertIcon: { width: 32, height: 32, borderRadius: 7, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  networkAlertText: { flex: 1 },
  networkAlertTitle: { fontSize: 14, fontWeight: '600', marginBottom: 2 },
  networkAlertMessage: { fontSize: 12 },
  networkAlertClose: { width: 28, height: 28, borderRadius: 7, justifyContent: 'center', alignItems: 'center', marginLeft: 8 },
  
  // Header
  header: { paddingVertical: 12, borderBottomWidth: 1 },
  headerContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 },
  backButton: { width: 36, height: 36, borderRadius: 7, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  newInvoiceButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 7 },
  newInvoiceButtonText: { fontSize: 13, fontWeight: '600' },
  
  // Search
  searchContainer: { paddingHorizontal: 16, paddingVertical: 10 },
  searchInputContainer: { flexDirection: 'row', alignItems: 'center', borderRadius: 7, borderWidth: 1, paddingHorizontal: 12 },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 10 },
  
  // Stats
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 10, marginBottom: 16 },
  statCard: { flex: 1, minWidth: '45%', borderRadius: 7, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, position: 'relative', overflow: 'hidden' },
  statNumber: { fontSize: 18, fontWeight: '700' },
  statLabel: { fontSize: 11, marginTop: 2 },
  statWatermark: { position: 'absolute', bottom: -8, right: -8, transform: [{ rotate: '-15deg' }] },
  
  // Separator
  separatorContainer: { flexDirection: 'row', alignItems: 'center', marginVertical: 12, paddingHorizontal: 16 },
  separatorLine: { flex: 1, height: 1 },
  separatorText: { paddingHorizontal: 10, fontSize: 11, fontWeight: '600' },
  
  // Filter Tabs
  filterContainer: { marginBottom: 16 },
  filterScroll: { paddingHorizontal: 16, gap: 8 },
  filterTab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 7, borderWidth: 1 },
  filterText: { fontSize: 11, fontWeight: '600' },
  filterBadge: { paddingHorizontal: 5, paddingVertical: 2, borderRadius: 8 },
  filterBadgeText: { fontSize: 9, fontWeight: '600' },
  
  // Invoice Card
  invoiceCard: { marginHorizontal: 16, marginBottom: 10, borderRadius: 7, borderWidth: 1, padding: 12, position: 'relative', overflow: 'hidden' },
  invoiceWatermark: { position: 'absolute', bottom: -4, right: -4, transform: [{ rotate: '-15deg' }] },
  invoiceWatermarkText: { fontSize: 52, fontWeight: '900' },
  invoiceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  invoiceNumberContainer: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  invoiceNumber: { fontSize: 14, fontWeight: '700' },
  statusBadge: { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 10, borderWidth: 1 },
  statusText: { fontSize: 10, fontWeight: '600' },
  invoiceClient: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 8 },
  invoiceClientText: { fontSize: 13, fontWeight: '500' },
  invoiceFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  invoiceDates: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  invoiceDateText: { fontSize: 10 },
  invoiceAmount: { fontSize: 16, fontWeight: '700' },
  
  // Empty State
  emptyState: { marginHorizontal: 16, padding: 30, borderRadius: 7, alignItems: 'center', borderWidth: 1, borderStyle: 'dashed' },
  emptyStateText: { fontSize: 13, marginTop: 10, marginBottom: 16 },
  createButton: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 7 },
  createButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  
  scrollContent: { paddingBottom: 0 },
  
  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { borderRadius: 7, width: '90%', maxWidth: 400, borderWidth: 1, overflow: 'hidden' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderBottomWidth: 1 },
  modalTitle: { fontSize: 16, fontWeight: '600' },
  modalBody: { padding: 14 },
  modalStatus: { alignItems: 'center', marginBottom: 10 },
  modalStatusBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 18 },
  modalStatusText: { fontSize: 11, fontWeight: '600' },
  modalNumber: { fontSize: 16, fontWeight: '700', textAlign: 'center', marginBottom: 14 },
  modalInfoRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  modalInfoLabel: { fontSize: 12, fontWeight: '500' },
  modalInfoValue: { fontSize: 12 },
  modalAmountContainer: { marginTop: 10, padding: 10, borderRadius: 7, alignItems: 'center' },
  modalAmountLabel: { fontSize: 11, marginBottom: 3 },
  modalAmount: { fontSize: 18, fontWeight: '700' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  modalButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8, borderRadius: 7 },
  modalButtonText: { fontSize: 13, fontWeight: '500' },
});