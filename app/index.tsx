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
  QUOTATIONS: '@cache:quotations',
};

type Invoice = {
  id: string;
  invoice_number: string;
  client_name: string;
  client_email?: string;
  client_company?: string;
  issue_date: string;
  due_date: string;
  total: number;
  status: string;
  created_at: string;
};

type Quotation = {
  id: string;
  quotation_number: string;
  client_name: string;
  client_email?: string;
  client_company?: string;
  issue_date: string;
  valid_until: string;
  total: number;
  status: string;
  created_at: string;
};

// GLOBAL CACHE - persists across component remounts
let globalInvoices: Invoice[] = [];
let globalQuotations: Quotation[] = [];
let globalCacheLoaded = false;
let isFetchingInProgress = false;
let lastFetchTime = 0;
const FETCH_DEBOUNCE_MS = 5000;

// Light theme shadow
const lightShadow = {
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
};

// Shimmer Components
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

const ShimmerItemCard = ({ isDark }: { isDark: boolean }) => (
  <View style={[styles.itemCard, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5' }]}>
    <View style={styles.itemHeader}>
      <View style={styles.itemNumberContainer}>
        <ShimmerWave width={16} height={12} isDark={isDark} />
        <ShimmerWave width={100} height={14} isDark={isDark} />
        <ShimmerWave width={60} height={12} isDark={isDark} />
      </View>
      <ShimmerWave width={60} height={20} isDark={isDark} />
    </View>
    <View style={styles.itemClient}>
      <ShimmerWave width={14} height={12} isDark={isDark} />
      <ShimmerWave width={150} height={14} isDark={isDark} />
    </View>
    <View style={styles.itemFooter}>
      <View style={styles.itemDates}>
        <ShimmerWave width={10} height={10} isDark={isDark} />
        <ShimmerWave width={60} height={10} isDark={isDark} />
      </View>
      <ShimmerWave width={80} height={16} isDark={isDark} />
    </View>
  </View>
);

export default function DashboardScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const { colors, isDark, toggleTheme } = useTheme();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<'all' | 'invoices' | 'quotations'>('all');
  
  // Initialize state with global data IMMEDIATELY
  const [invoices, setInvoices] = useState<Invoice[]>(globalInvoices);
  const [quotations, setQuotations] = useState<Quotation[]>(globalQuotations);
  const [loading, setLoading] = useState(!globalCacheLoaded);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<Invoice | Quotation | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);
  const [networkAlertType, setNetworkAlertType] = useState<'error' | 'success'>('error');
  const networkAlertAnim = useRef(new Animated.Value(0)).current;
  const [displayCount, setDisplayCount] = useState(10);
  
  const formatCurrency = (amount: number) => `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2 })}`;
  const formatDate = (dateString: string) => new Date(dateString).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });

  const getStatusStyle = (status: string) => {
    const s = status.toLowerCase();
    if (s === 'paid' || s === 'accepted') return { color: colors.success, bg: `${colors.success}15`, border: colors.success };
    if (s === 'pending') return { color: colors.warning, bg: `${colors.warning}15`, border: colors.warning };
    if (s === 'overdue' || s === 'expired') return { color: colors.error, bg: `${colors.error}15`, border: colors.error };
    return { color: colors.textMuted, bg: 'transparent', border: colors.border };
  };

  // Sort items by created_at (newest first)
  const sortedInvoices = useMemo(() => 
    [...invoices].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [invoices]
  );
  
  const sortedQuotations = useMemo(() => 
    [...quotations].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [quotations]
  );

  const stats = {
    totalInvoices: invoices.length,
    totalQuotations: quotations.length,
    totalItems: invoices.length + quotations.length,
    paidAmount: invoices.filter(i => i.status === 'paid').reduce((s, i) => s + i.total, 0),
    pendingAmount: [...invoices.filter(i => i.status === 'pending'), ...quotations.filter(q => q.status === 'pending')].reduce((s, i) => s + i.total, 0),
  };

  // Reset display count when tab changes
  useEffect(() => {
    setDisplayCount(10);
  }, [activeTab]);

  // ============ CACHE FUNCTIONS ============
  
  const loadFromStorage = async () => {
    try {
      const [invoicesCache, quotationsCache] = await AsyncStorage.multiGet([
        CACHE_KEYS.INVOICES,
        CACHE_KEYS.QUOTATIONS,
      ]);
      
      let hasData = false;
      if (invoicesCache[1]) {
        globalInvoices = JSON.parse(invoicesCache[1]);
        setInvoices(globalInvoices);
        hasData = true;
      }
      if (quotationsCache[1]) {
        globalQuotations = JSON.parse(quotationsCache[1]);
        setQuotations(globalQuotations);
        hasData = true;
      }
      
      if (hasData) {
        globalCacheLoaded = true;
        setLoading(false);
        console.log('✅ Loaded from storage');
      }
      return hasData;
    } catch (error) {
      console.error('Error loading from storage:', error);
      return false;
    }
  };

  const saveToStorage = async (invoicesData: Invoice[], quotationsData: Quotation[]) => {
    try {
      await AsyncStorage.multiSet([
        [CACHE_KEYS.INVOICES, JSON.stringify(invoicesData)],
        [CACHE_KEYS.QUOTATIONS, JSON.stringify(quotationsData)],
      ]);
      globalInvoices = invoicesData;
      globalQuotations = quotationsData;
      setInvoices(invoicesData);
      setQuotations(quotationsData);
      console.log('💾 Saved to storage');
    } catch (error) {
      console.error('Error saving to storage:', error);
    }
  };

  const backgroundFetch = async () => {
    if (isFetchingInProgress) return;
    
    const now = Date.now();
    if (now - lastFetchTime < FETCH_DEBOUNCE_MS) return;
    
    try {
      const networkState = await NetInfo.fetch();
      if (!networkState.isConnected) return;
      
      isFetchingInProgress = true;
      lastFetchTime = now;
      console.log('🌐 Fetching from Supabase...');
      
      const invoicesResponse = await fetch(`${SUPABASE_URL}/rest/v1/invoices?select=*&order=created_at.desc&limit=100`, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
      });
      const quotationsResponse = await fetch(`${SUPABASE_URL}/rest/v1/quotations?select=*&order=created_at.desc&limit=100`, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
      });
      
      if (invoicesResponse.ok && quotationsResponse.ok) {
        const newInvoices = await invoicesResponse.json();
        const newQuotations = await quotationsResponse.json();
        await saveToStorage(newInvoices || [], newQuotations || []);
        console.log('✅ Background fetch complete');
      }
    } catch (error) {
      console.error('Background fetch error:', error);
    } finally {
      isFetchingInProgress = false;
    }
  };

  const initialize = async () => {
    if (globalCacheLoaded && (globalInvoices.length > 0 || globalQuotations.length > 0)) {
      console.log('✅ Using existing global cache');
      setInvoices(globalInvoices);
      setQuotations(globalQuotations);
      setLoading(false);
      backgroundFetch();
      return;
    }
    
    console.log('🚀 First time loading...');
    setLoading(true);
    const hasCache = await loadFromStorage();
    
    if (hasCache) {
      globalCacheLoaded = true;
      setLoading(false);
      backgroundFetch();
    } else {
      await backgroundFetch();
      globalCacheLoaded = true;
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

  // Network monitoring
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
    if (type === 'success') setTimeout(() => hideNetworkMessage(), 2000);
  };

  const hideNetworkMessage = () => {
    Animated.timing(networkAlertAnim, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => setShowNetworkAlert(false));
  };

  // Initialize on mount
  useEffect(() => {
    initialize();
  }, []);

  // On focus - update from global cache instantly
  useFocusEffect(
    useCallback(() => {
      console.log('📍 Dashboard focused');
      if (globalInvoices.length > 0 || globalQuotations.length > 0) {
        setInvoices(globalInvoices);
        setQuotations(globalQuotations);
        setLoading(false);
      } else if (globalCacheLoaded) {
        setLoading(false);
      }
      backgroundFetch();
      return () => {};
    }, [])
  );

  const handleTabChange = useCallback((tab: 'all' | 'invoices' | 'quotations') => {
    setActiveTab(tab);
  }, []);

  const loadMoreItems = () => {
    const totalItems = sortedInvoices.length + sortedQuotations.length;
    const newCount = displayCount + 10;
    if (newCount <= totalItems) {
      setDisplayCount(newCount);
    } else {
      setDisplayCount(totalItems);
    }
  };

  const getFilteredItems = () => {
    let items: (Invoice | Quotation)[] = [];
    if (activeTab === 'invoices') items = sortedInvoices;
    else if (activeTab === 'quotations') items = sortedQuotations;
    else items = [...sortedInvoices, ...sortedQuotations].sort((a, b) => 
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    
    if (activeTab === 'all') {
      items = items.slice(0, displayCount);
    } else if (activeTab === 'invoices') {
      items = items.slice(0, 10);
    } else if (activeTab === 'quotations') {
      items = items.slice(0, 10);
    }
    
    return items.filter(item =>
      ('invoice_number' in item ? item.invoice_number : item.quotation_number).toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.client_name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  };

  const filteredItems = getFilteredItems();

  const navigateToDetail = (item: Invoice | Quotation) => {
    const isInvoice = 'invoice_number' in item;
    if (isInvoice) {
      router.push({ pathname: '/invoice-detail', params: { id: item.id } });
    } else {
      router.push({ pathname: '/quotation-detail', params: { id: item.id } });
    }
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
        <View style={styles.logo}>
          <Image source={require('../assets/images/logo1.png')} style={styles.logoImage} resizeMode="contain" />
          <Text style={[styles.logoText, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>InvoicePro</Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity style={[styles.iconButton, { backgroundColor: `${colors.text}15` }]} onPress={toggleTheme}>
            <Icon name={isDark ? "sun" : "moon"} size={18} color={colors.text} />
          </TouchableOpacity>
          <TouchableOpacity style={[styles.iconButton, { backgroundColor: `${colors.text}15` }]} onPress={() => router.push('/create-options')}>
            <Icon name="plus" size={18} color={colors.text} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  const renderSearchBar = () => (
    <View style={[styles.searchContainer, { backgroundColor: colors.background }]}>
      <View style={[styles.searchInputContainer, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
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
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border, position: 'relative', overflow: 'hidden' }, !isDark && lightShadow]}>
            <Icon name="file-invoice" size={20} color={colors.text} />
            <View>
              <Text style={[styles.statNumber, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{stats.totalInvoices}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Invoices</Text>
            </View>
            <View style={styles.statWatermark}>
              <Icon name="file-invoice" size={32} color={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'} />
            </View>
          </View>
          
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border, position: 'relative', overflow: 'hidden' }, !isDark && lightShadow]}>
            <Icon name="quote-right" size={20} color={colors.text} />
            <View>
              <Text style={[styles.statNumber, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{stats.totalQuotations}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Quotations</Text>
            </View>
            <View style={styles.statWatermark}>
              <Icon name="quote-right" size={32} color={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'} />
            </View>
          </View>
          
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border, position: 'relative', overflow: 'hidden' }, !isDark && lightShadow]}>
            <Icon name="check-circle" size={20} color={colors.success} />
            <View>
              <Text style={[styles.statNumber, { color: colors.success, fontSize: 14, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(stats.paidAmount)}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Paid</Text>
            </View>
            <View style={styles.statWatermark}>
              <Icon name="check-circle" size={32} color={isDark ? 'rgba(16,185,129,0.08)' : 'rgba(16,185,129,0.06)'} />
            </View>
          </View>
          
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border, position: 'relative', overflow: 'hidden' }, !isDark && lightShadow]}>
            <Icon name="clock" size={20} color={colors.warning} />
            <View>
              <Text style={[styles.statNumber, { color: colors.warning, fontSize: 14, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(stats.pendingAmount)}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Pending</Text>
            </View>
            <View style={styles.statWatermark}>
              <Icon name="clock" size={32} color={isDark ? 'rgba(245,158,11,0.08)' : 'rgba(245,158,11,0.06)'} />
            </View>
          </View>
        </>
      )}
    </View>
  );

  const renderSeparator = () => (
    <View style={styles.separatorContainer}>
      <View style={[styles.separatorLine, { backgroundColor: colors.border }]} />
      <Text style={[styles.separatorText, { backgroundColor: colors.background, color: colors.textMuted, fontFamily: 'Orbitron-SemiBold' }]}>MANAGE</Text>
      <View style={[styles.separatorLine, { backgroundColor: colors.border }]} />
    </View>
  );

  const renderTabs = () => (
    <View style={styles.tabsContainer}>
      <TouchableOpacity 
        onPress={() => handleTabChange('all')} 
        style={[
          styles.tab, 
          { backgroundColor: colors.card, borderColor: colors.border },
          activeTab === 'all' && { backgroundColor: colors.text, borderColor: colors.text },
          !isDark && lightShadow,
        ]}
      >
        <Icon name="layer-group" size={14} color={activeTab === 'all' ? colors.background : colors.textMuted} />
        <Text style={[styles.tabText, { fontFamily: 'Orbitron-SemiBold', color: activeTab === 'all' ? colors.background : colors.textMuted }]}>ALL</Text>
        <View style={[styles.tabBadge, activeTab === 'all' ? { backgroundColor: colors.background === '#000000' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.1)' } : { backgroundColor: `${colors.textMuted}20` }]}>
          <Text style={[styles.tabBadgeText, { fontFamily: 'Orbitron-SemiBold', color: activeTab === 'all' ? colors.text : colors.textMuted }]}>{stats.totalItems}</Text>
        </View>
      </TouchableOpacity>
      
      <TouchableOpacity 
        onPress={() => handleTabChange('invoices')} 
        style={[
          styles.tab, 
          { backgroundColor: colors.card, borderColor: colors.border },
          activeTab === 'invoices' && { backgroundColor: colors.text, borderColor: colors.text },
          !isDark && lightShadow,
        ]}
      >
        <Icon name="file-invoice" size={14} color={activeTab === 'invoices' ? colors.background : colors.textMuted} />
        <Text style={[styles.tabText, { fontFamily: 'Orbitron-SemiBold', color: activeTab === 'invoices' ? colors.background : colors.textMuted }]}>INVOICES</Text>
        <View style={[styles.tabBadge, activeTab === 'invoices' ? { backgroundColor: colors.background === '#000000' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.1)' } : { backgroundColor: `${colors.textMuted}20` }]}>
          <Text style={[styles.tabBadgeText, { fontFamily: 'Orbitron-SemiBold', color: activeTab === 'invoices' ? colors.text : colors.textMuted }]}>{invoices.length}</Text>
        </View>
      </TouchableOpacity>
      
      <TouchableOpacity 
        onPress={() => handleTabChange('quotations')} 
        style={[
          styles.tab, 
          { backgroundColor: colors.card, borderColor: colors.border },
          activeTab === 'quotations' && { backgroundColor: colors.text, borderColor: colors.text },
          !isDark && lightShadow,
        ]}
      >
        <Icon name="quote-right" size={14} color={activeTab === 'quotations' ? colors.background : colors.textMuted} />
        <Text style={[styles.tabText, { fontFamily: 'Orbitron-SemiBold', color: activeTab === 'quotations' ? colors.background : colors.textMuted }]}>QUOTATIONS</Text>
        <View style={[styles.tabBadge, activeTab === 'quotations' ? { backgroundColor: colors.background === '#000000' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.1)' } : { backgroundColor: `${colors.textMuted}20` }]}>
          <Text style={[styles.tabBadgeText, { fontFamily: 'Orbitron-SemiBold', color: activeTab === 'quotations' ? colors.text : colors.textMuted }]}>{quotations.length}</Text>
        </View>
      </TouchableOpacity>
    </View>
  );

  const renderItem = (item: Invoice | Quotation) => {
    const isInvoice = 'invoice_number' in item;
    const number = isInvoice ? item.invoice_number : item.quotation_number;
    const watermark = isInvoice ? 'INV' : 'QUO';
    const status = item.status;
    const statusStyle = getStatusStyle(status);
    const dateField = isInvoice ? item.due_date : item.valid_until;
    const dateLabel = isInvoice ? 'Due:' : 'Valid:';
    const dateIcon = isInvoice ? 'clock' : 'hourglass';
    const issueDate = formatDate(item.issue_date);
    const dueDate = formatDate(dateField);

    return (
      <TouchableOpacity 
        key={item.id} 
        style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]} 
        activeOpacity={0.7} 
        onPress={() => navigateToDetail(item)}
      >
        <View style={styles.itemWatermark}>
          <Text style={[styles.itemWatermarkText, { color: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)', fontFamily: 'Orbitron-Black' }]}>{watermark}</Text>
        </View>
        
        <View style={styles.itemHeader}>
          <View style={styles.itemNumberContainer}>
            <Icon name="hashtag" size={12} color={colors.textMuted} />
            <Text style={[styles.itemNumber, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{number}</Text>
            <View style={[styles.itemTypeBadge, { borderColor: colors.border }]}>
              <Text style={[styles.itemTypeText, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>{isInvoice ? 'INVOICE' : 'QUOTATION'}</Text>
            </View>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg, borderColor: statusStyle.border }]}>
            <Text style={[styles.statusText, { color: statusStyle.color, fontFamily: 'Orbitron-SemiBold' }]}>{status.toUpperCase()}</Text>
          </View>
        </View>
        
        <View style={styles.itemClient}>
          <Icon name="building" size={12} color={colors.textMuted} />
          <Text style={[styles.itemClientText, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{item.client_name}</Text>
        </View>
        
        <View style={styles.itemFooter}>
          <View style={styles.itemDates}>
            <Icon name="calendar" size={10} color={colors.textMuted} />
            <Text style={[styles.itemDateText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{issueDate}</Text>
            <Icon name={dateIcon} size={10} color={colors.textMuted} style={{ marginLeft: 6 }} />
            <Text style={[styles.itemDateText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{dateLabel} {dueDate}</Text>
          </View>
          <Text style={[styles.itemAmount, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(item.total)}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderViewAllButton = () => {
    const totalItems = sortedInvoices.length + sortedQuotations.length;
    
    if (activeTab === 'all' && displayCount < totalItems) {
      return (
        <TouchableOpacity 
          style={[styles.viewAllButton, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}
          onPress={loadMoreItems}
        >
          <Text style={[styles.viewAllButtonText, { color: colors.text, fontFamily: 'Orbitron-SemiBold' }]}>
            View More ({displayCount} of {totalItems}) →
          </Text>
        </TouchableOpacity>
      );
    }
    if (activeTab === 'invoices' && stats.totalInvoices > 10) {
      return (
        <TouchableOpacity 
          style={[styles.viewAllButton, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}
          onPress={() => router.push('/invoices')}
        >
          <Text style={[styles.viewAllButtonText, { color: colors.text, fontFamily: 'Orbitron-SemiBold' }]}>
            View All Invoices ({stats.totalInvoices}) →
          </Text>
        </TouchableOpacity>
      );
    }
    if (activeTab === 'quotations' && stats.totalQuotations > 10) {
      return (
        <TouchableOpacity 
          style={[styles.viewAllButton, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}
          onPress={() => router.push('/quotations')}
        >
          <Text style={[styles.viewAllButtonText, { color: colors.text, fontFamily: 'Orbitron-SemiBold' }]}>
            View All Quotations ({stats.totalQuotations}) →
          </Text>
        </TouchableOpacity>
      );
    }
    return null;
  };

  const showShimmer = loading && invoices.length === 0 && quotations.length === 0;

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
        {renderSeparator()}
        {renderTabs()}
        
        {showShimmer ? (
          <>
            <ShimmerItemCard isDark={isDark} />
            <ShimmerItemCard isDark={isDark} />
            <ShimmerItemCard isDark={isDark} />
            <ShimmerItemCard isDark={isDark} />
          </>
        ) : filteredItems.length === 0 ? (
          <View style={[styles.emptyState, { backgroundColor: colors.cardSecondary, borderColor: colors.border }, !isDark && lightShadow]}>
            <Icon name="search" size={50} color={colors.textMuted} />
            <Text style={[styles.emptyStateText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>No items found</Text>
          </View>
        ) : (
          <>
            {filteredItems.map(item => renderItem(item))}
            {renderViewAllButton()}
          </>
        )}
      </ScrollView>
      
      <BottomNav />

      {/* Detail Modal */}
      <Modal visible={showModal} transparent animationType="fade" onRequestClose={() => setShowModal(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowModal(false)}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
                {'invoice_number' in (selectedItem || {}) ? 'Invoice Details' : 'Quotation Details'}
              </Text>
              <TouchableOpacity onPress={() => setShowModal(false)}>
                <Icon name="times" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            
            {selectedItem && (
              <View style={styles.modalBody}>
                <View style={styles.modalStatus}>
                  <View style={[styles.modalStatusBadge, { backgroundColor: getStatusStyle(selectedItem.status).bg }]}>
                    <Text style={[styles.modalStatusText, { color: getStatusStyle(selectedItem.status).color, fontFamily: 'Orbitron-SemiBold' }]}>
                      {selectedItem.status.toUpperCase()}
                    </Text>
                  </View>
                </View>
                
                <Text style={[styles.modalNumber, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
                  {'invoice_number' in selectedItem ? selectedItem.invoice_number : selectedItem.quotation_number}
                </Text>
                
                <View style={styles.modalInfoRow}>
                  <Text style={[styles.modalInfoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Client:</Text>
                  <Text style={[styles.modalInfoValue, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{selectedItem.client_name}</Text>
                </View>
                
                <View style={styles.modalInfoRow}>
                  <Text style={[styles.modalInfoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Email:</Text>
                  <Text style={[styles.modalInfoValue, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{selectedItem.client_email || '—'}</Text>
                </View>
                
                <View style={styles.modalInfoRow}>
                  <Text style={[styles.modalInfoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Issue Date:</Text>
                  <Text style={[styles.modalInfoValue, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{formatDate(selectedItem.issue_date)}</Text>
                </View>
                
                <View style={styles.modalInfoRow}>
                  <Text style={[styles.modalInfoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>
                    {'invoice_number' in selectedItem ? 'Due Date:' : 'Valid Until:'}
                  </Text>
                  <Text style={[styles.modalInfoValue, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>
                    {formatDate('invoice_number' in selectedItem ? selectedItem.due_date : selectedItem.valid_until)}
                  </Text>
                </View>
                
                <View style={[styles.modalAmountContainer, { backgroundColor: colors.cardSecondary }]}>
                  <Text style={[styles.modalAmountLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Total Amount</Text>
                  <Text style={[styles.modalAmount, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(selectedItem.total)}</Text>
                </View>
                
                <View style={styles.modalActions}>
                  <TouchableOpacity style={[styles.modalButton, { backgroundColor: `${colors.text}15` }]}>
                    <Icon name="download" size={16} color={colors.text} />
                    <Text style={[styles.modalButtonText, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>PDF</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.modalButton, { backgroundColor: `${colors.text}15` }]}>
                    <Icon name="share-alt" size={16} color={colors.text} />
                    <Text style={[styles.modalButtonText, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>Share</Text>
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
  logo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoImage: { width: 36, height: 36, borderRadius: 18 },
  logoText: { fontSize: 20, fontWeight: '700' },
  headerActions: { flexDirection: 'row', gap: 10 },
  iconButton: { width: 36, height: 36, borderRadius: 7, justifyContent: 'center', alignItems: 'center' },
  
  // Search
  searchContainer: { paddingHorizontal: 16, paddingVertical: 10 },
  searchInputContainer: { flexDirection: 'row', alignItems: 'center', borderRadius: 7, borderWidth: 1, paddingHorizontal: 12 },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 10 },
  
  // Stats
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 10, marginBottom: 20 },
  statCard: { flex: 1, minWidth: '45%', borderRadius: 7, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, position: 'relative', overflow: 'hidden' },
  statNumber: { fontSize: 18, fontWeight: '700' },
  statLabel: { fontSize: 11, marginTop: 2 },
  statWatermark: { position: 'absolute', bottom: -8, right: -8, transform: [{ rotate: '-15deg' }] },
  
  // Separator
  separatorContainer: { flexDirection: 'row', alignItems: 'center', marginVertical: 12, paddingHorizontal: 16 },
  separatorLine: { flex: 1, height: 1 },
  separatorText: { paddingHorizontal: 10, fontSize: 11, fontWeight: '600' },
  
  // Tabs
  tabsContainer: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 16 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 8, borderRadius: 7, borderWidth: 1 },
  tabText: { fontSize: 11, fontWeight: '600' },
  tabBadge: { paddingHorizontal: 5, paddingVertical: 2, borderRadius: 8 },
  tabBadgeText: { fontSize: 9, fontWeight: '600' },
  
  // Item Card
  itemCard: { marginHorizontal: 16, marginBottom: 10, borderRadius: 7, borderWidth: 1, padding: 12, position: 'relative', overflow: 'hidden' },
  itemWatermark: { position: 'absolute', bottom: -4, right: -4, transform: [{ rotate: '-15deg' }] },
  itemWatermarkText: { fontSize: 52, fontWeight: '900' },
  itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  itemNumberContainer: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  itemNumber: { fontSize: 14, fontWeight: '700' },
  itemTypeBadge: { paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, borderWidth: 0.5 },
  itemTypeText: { fontSize: 9, fontWeight: '500' },
  statusBadge: { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 10, borderWidth: 1 },
  statusText: { fontSize: 10, fontWeight: '600' },
  itemClient: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 8 },
  itemClientText: { fontSize: 13, fontWeight: '500' },
  itemFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  itemDates: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  itemDateText: { fontSize: 10 },
  itemAmount: { fontSize: 16, fontWeight: '700' },
  
  // View All Button
  viewAllButton: { marginHorizontal: 16, marginTop: 8, marginBottom: 16, padding: 12, borderRadius: 7, borderWidth: 1, alignItems: 'center' },
  viewAllButtonText: { fontSize: 13, fontWeight: '600' },
  
  // Empty State
  emptyState: { marginHorizontal: 16, padding: 30, borderRadius: 7, alignItems: 'center', borderWidth: 1, borderStyle: 'dashed' },
  emptyStateText: { fontSize: 13, marginTop: 10 },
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