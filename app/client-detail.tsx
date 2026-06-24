import React, { useState, useEffect, useRef, useCallback } from 'react';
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
  Linking,
  Animated,
  Modal,
  Platform,
} from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/FontAwesome6';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from './contexts/ThemeContext';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Supabase configuration
const SUPABASE_URL = 'https://balpwwwsmekiwtznuqnd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_MXWTSjd8S8no2SgVip5RPw_DNhJsk6e';

// Cache keys
const getClientCacheKey = (clientId: string) => `@cache:client:${clientId}`;
const getClientInvoicesKey = (clientId: string) => `@cache:client:${clientId}:invoices`;
const getClientQuotationsKey = (clientId: string) => `@cache:client:${clientId}:quotations`;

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

interface Client {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  address: string;
  invoice_count: number;
  quotation_count: number;
  total_amount: number;
}

interface Invoice {
  id: string;
  invoice_number: string;
  total: number;
  status: string;
  due_date: string;
  issue_date: string;
  created_at: string;
}

interface Quotation {
  id: string;
  quotation_number: string;
  total: number;
  status: string;
  valid_until: string;
  issue_date: string;
  created_at: string;
}

// GLOBAL CACHE - persists across component remounts
let cachedClient: Client | null = null;
let cachedClientId: string | null = null;
let cachedInvoices: Invoice[] = [];
let cachedQuotations: Quotation[] = [];
let cacheLoaded = false;
let isFetching = false;
let lastFetchTime = 0;
const FETCH_DEBOUNCE_MS = 10000;

// Shimmer Components
const ShimmerBlock = ({ width, height, isDark, style }: { width: number | string; height: number; isDark: boolean; style?: any }) => {
  const baseColor = isDark ? '#1a1c21' : '#E5E5E5';
  return (
    <View style={[{ width, height, backgroundColor: baseColor, borderRadius: 7 }, style]} />
  );
};

const ShimmerInfoCard = ({ isDark }: { isDark: boolean }) => (
  <View style={[styles.infoCard, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5' }]}>
    <View style={styles.infoHeader}>
      <ShimmerBlock width={48} height={48} isDark={isDark} style={{ borderRadius: 24 }} />
      <View style={styles.infoHeaderText}>
        <ShimmerBlock width={150} height={18} isDark={isDark} style={{ marginBottom: 6 }} />
        <ShimmerBlock width={100} height={14} isDark={isDark} />
      </View>
    </View>
    <View style={[styles.infoDivider, { backgroundColor: isDark ? '#333333' : '#E5E5E5' }]} />
    <View style={styles.infoRow}>
      <ShimmerBlock width={80} height={14} isDark={isDark} />
      <ShimmerBlock width={150} height={14} isDark={isDark} />
    </View>
    <View style={styles.infoRow}>
      <ShimmerBlock width={80} height={14} isDark={isDark} />
      <ShimmerBlock width={150} height={14} isDark={isDark} />
    </View>
    <View style={styles.infoRow}>
      <ShimmerBlock width={80} height={14} isDark={isDark} />
      <ShimmerBlock width={150} height={14} isDark={isDark} />
    </View>
    <View style={styles.infoRow}>
      <ShimmerBlock width={80} height={14} isDark={isDark} />
      <ShimmerBlock width={200} height={14} isDark={isDark} />
    </View>
  </View>
);

const ShimmerStatsCard = ({ isDark }: { isDark: boolean }) => (
  <View style={styles.statsGrid}>
    <View style={[styles.statCard, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5' }]}>
      <ShimmerBlock width={36} height={36} isDark={isDark} style={{ borderRadius: 18 }} />
      <View style={styles.statInfo}>
        <ShimmerBlock width={50} height={16} isDark={isDark} style={{ marginBottom: 4 }} />
        <ShimmerBlock width={60} height={11} isDark={isDark} />
      </View>
    </View>
    <View style={[styles.statCard, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5' }]}>
      <ShimmerBlock width={36} height={36} isDark={isDark} style={{ borderRadius: 18 }} />
      <View style={styles.statInfo}>
        <ShimmerBlock width={50} height={16} isDark={isDark} style={{ marginBottom: 4 }} />
        <ShimmerBlock width={60} height={11} isDark={isDark} />
      </View>
    </View>
  </View>
);

const ShimmerTotalCard = ({ isDark }: { isDark: boolean }) => (
  <View style={[styles.totalCard, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5' }]}>
    <ShimmerBlock width={80} height={14} isDark={isDark} />
    <ShimmerBlock width={120} height={24} isDark={isDark} />
  </View>
);

const ShimmerRecentItem = ({ isDark }: { isDark: boolean }) => (
  <View style={[styles.recentItem, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5' }]}>
    <View style={styles.recentItemHeader}>
      <ShimmerBlock width={120} height={14} isDark={isDark} />
      <ShimmerBlock width={60} height={20} isDark={isDark} style={{ borderRadius: 4 }} />
    </View>
    <ShimmerBlock width={80} height={12} isDark={isDark} style={{ marginTop: 6 }} />
    <View style={styles.recentItemFooter}>
      <ShimmerBlock width={60} height={12} isDark={isDark} />
      <ShimmerBlock width={70} height={16} isDark={isDark} />
    </View>
  </View>
);

export default function ClientDetailScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const clientId = params.id as string;
  
  const [client, setClient] = useState<Client | null>(cachedClientId === clientId ? cachedClient : null);
  const [invoices, setInvoices] = useState<Invoice[]>(cachedInvoices);
  const [quotations, setQuotations] = useState<Quotation[]>(cachedQuotations);
  const [loading, setLoading] = useState(true); // Start with true
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'invoices' | 'quotations'>('invoices');
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [hasInitialData, setHasInitialData] = useState(cachedClient !== null);
  
  // Network state
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);
  const [networkAlertType, setNetworkAlertType] = useState<'error' | 'success'>('error');
  const networkAlertAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // ============ CACHE FUNCTIONS ============
  
  const loadFromCache = async () => {
    try {
      const [clientCache, invoicesCache, quotationsCache] = await Promise.all([
        AsyncStorage.getItem(getClientCacheKey(clientId)),
        AsyncStorage.getItem(getClientInvoicesKey(clientId)),
        AsyncStorage.getItem(getClientQuotationsKey(clientId)),
      ]);
      
      let hasData = false;
      
      if (clientCache) {
        const parsedClient = JSON.parse(clientCache);
        cachedClient = parsedClient;
        cachedClientId = clientId;
        setClient(parsedClient);
        hasData = true;
      }
      
      if (invoicesCache) {
        const parsedInvoices = JSON.parse(invoicesCache);
        cachedInvoices = parsedInvoices;
        setInvoices(parsedInvoices);
        hasData = true;
      }
      
      if (quotationsCache) {
        const parsedQuotations = JSON.parse(quotationsCache);
        cachedQuotations = parsedQuotations;
        setQuotations(parsedQuotations);
        hasData = true;
      }
      
      if (hasData) {
        cacheLoaded = true;
        setHasInitialData(true);
        console.log('✅ Loaded client data from cache');
      }
      return hasData;
    } catch (error) {
      console.error('Error loading from cache:', error);
      return false;
    }
  };

  const saveToCache = async (clientData: Client, invoicesData: Invoice[], quotationsData: Quotation[]) => {
    try {
      await Promise.all([
        AsyncStorage.setItem(getClientCacheKey(clientData.id), JSON.stringify(clientData)),
        AsyncStorage.setItem(getClientInvoicesKey(clientData.id), JSON.stringify(invoicesData)),
        AsyncStorage.setItem(getClientQuotationsKey(clientData.id), JSON.stringify(quotationsData)),
      ]);
      cachedClient = clientData;
      cachedClientId = clientData.id;
      cachedInvoices = invoicesData;
      cachedQuotations = quotationsData;
      setClient(clientData);
      setInvoices(invoicesData);
      setQuotations(quotationsData);
      setHasInitialData(true);
      console.log('💾 Saved client data to cache');
    } catch (error) {
      console.error('Error saving to cache:', error);
    }
  };

  const fetchFromSupabase = async () => {
    if (isFetching) return;
    
    const now = Date.now();
    if (now - lastFetchTime < FETCH_DEBOUNCE_MS && cacheLoaded) {
      console.log('⏳ Skipping fetch - too soon (debounced)');
      return;
    }
    
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      if (!hasInitialData) {
        setLoading(false);
      }
      return;
    }

    try {
      isFetching = true;
      lastFetchTime = now;
      console.log('🌐 Fetching client data from Supabase...');
      
      const clientData: Client = {
        id: clientId,
        name: params.name as string || '',
        email: params.email as string || '',
        phone: params.phone as string || '',
        company: params.company as string || '',
        address: params.address as string || '',
        invoice_count: parseInt(params.invoice_count as string) || 0,
        quotation_count: parseInt(params.quotation_count as string) || 0,
        total_amount: parseFloat(params.total_amount as string) || 0,
      };
      
      const invoicesResponse = await fetch(
        `${SUPABASE_URL}/rest/v1/invoices?client_name=eq.${encodeURIComponent(clientData.name)}&select=id,invoice_number,total,status,due_date,issue_date,created_at&order=created_at.desc`,
        {
          headers: {
            'apikey': SUPABASE_KEY,
            'Authorization': `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
          },
        }
      );

      const quotationsResponse = await fetch(
        `${SUPABASE_URL}/rest/v1/quotations?client_name=eq.${encodeURIComponent(clientData.name)}&select=id,quotation_number,total,status,valid_until,issue_date,created_at&order=created_at.desc`,
        {
          headers: {
            'apikey': SUPABASE_KEY,
            'Authorization': `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
          },
        }
      );

      let invoicesData: Invoice[] = [];
      let quotationsData: Quotation[] = [];

      if (invoicesResponse.ok) {
        invoicesData = await invoicesResponse.json();
      }

      if (quotationsResponse.ok) {
        quotationsData = await quotationsResponse.json();
      }
      
      await saveToCache(clientData, invoicesData || [], quotationsData || []);
      cacheLoaded = true;
      console.log('✅ Client data fetched and cached');
    } catch (error) {
      console.error('Error fetching client data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
      isFetching = false;
    }
  };

  // Initialize - load from cache first
  const initialize = async () => {
    setLoading(true);
    const hasCache = await loadFromCache();
    
    if (hasCache) {
      // Has cache - show data immediately, then background fetch
      setLoading(false);
      fetchFromSupabase();
    } else {
      // No cache - fetch from network
      await fetchFromSupabase();
      setLoading(false);
    }
  };

  // Initialize on mount
  useEffect(() => {
    if (clientId) {
      initialize();
    }
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();
  }, [clientId]);

  // On focus - background refresh
  useFocusEffect(
    useCallback(() => {
      console.log('📍 Client detail focused');
      if (hasInitialData) {
        NetInfo.fetch().then(networkState => {
          if (networkState.isConnected) {
            fetchFromSupabase();
          }
        });
      }
      return () => {};
    }, [hasInitialData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchFromSupabase();
    setRefreshing(false);
  };

  const showNetworkMessage = (type: 'error' | 'success') => {
    setShowNetworkAlert(true);
    setNetworkAlertType(type);
    
    Animated.timing(networkAlertAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
    
    if (type === 'success') {
      setTimeout(() => {
        hideNetworkMessage();
      }, 3000);
    }
  };

  const hideNetworkMessage = () => {
    Animated.timing(networkAlertAnim, {
      toValue: 0,
      duration: 300,
      useNativeDriver: true,
    }).start(() => {
      setShowNetworkAlert(false);
    });
  };

  const formatCurrency = (amount: number) => {
    return `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2 })}`;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-KE', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const getStatusStyle = (status: string) => {
    const s = status.toLowerCase();
    if (s === 'paid' || s === 'accepted') {
      return { color: colors.success, bg: `${colors.success}15`, border: colors.success };
    }
    if (s === 'pending') {
      return { color: colors.warning, bg: `${colors.warning}15`, border: colors.warning };
    }
    if (s === 'overdue' || s === 'expired') {
      return { color: colors.error, bg: `${colors.error}15`, border: colors.error };
    }
    return { color: colors.textMuted, bg: `${colors.textMuted}15`, border: colors.border };
  };

  const renderNetworkAlert = () => {
    if (!showNetworkAlert) return null;

    const isError = networkAlertType === 'error';
    const backgroundColor = isError ? `${colors.error}20` : `${colors.success}20`;
    const borderColor = isError ? `${colors.error}40` : `${colors.success}40`;
    const iconColor = isError ? colors.error : colors.success;
    const iconName = isError ? 'wifi-slash' : 'wifi';
    const title = isError ? 'No Network Connection' : 'Connection Restored';
    const message = isError ? 'Showing cached data' : 'Syncing with server...';

    return (
      <Animated.View 
        style={[
          styles.networkAlert,
          {
            backgroundColor,
            borderColor,
            opacity: networkAlertAnim,
            transform: [{
              translateY: networkAlertAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [-20, 0]
              })
            }]
          }
        ]}
      >
        <View style={styles.networkAlertContent}>
          <View style={[styles.networkAlertIcon, { backgroundColor: `${iconColor}20` }]}>
            <Icon name={iconName} size={16} color={iconColor} />
          </View>
          <View style={styles.networkAlertText}>
            <Text style={[styles.networkAlertTitle, { color: iconColor, fontFamily: 'Orbitron-Bold' }]}>
              {title}
            </Text>
            <Text style={[styles.networkAlertMessage, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
              {message}
            </Text>
          </View>
          <TouchableOpacity 
            onPress={hideNetworkMessage}
            style={[styles.networkAlertClose, { backgroundColor: `${iconColor}20` }]}
          >
            <Icon name="xmark" size={14} color={iconColor} />
          </TouchableOpacity>
        </View>
      </Animated.View>
    );
  };

  const handleAction = (action: string) => {
    setShowActionsModal(false);
    
    switch (action) {
      case 'create_invoice':
        router.push({
          pathname: '/create-invoice',
          params: {
            clientName: client?.name,
            clientEmail: client?.email,
            clientPhone: client?.phone,
            clientCompany: client?.company,
            clientAddress: client?.address,
          }
        });
        break;
        
      case 'create_quotation':
        router.push({
          pathname: '/create-quotation',
          params: {
            clientName: client?.name,
            clientEmail: client?.email,
            clientPhone: client?.phone,
            clientCompany: client?.company,
            clientAddress: client?.address,
          }
        });
        break;
        
      case 'share':
        Alert.alert('Info', 'Share client feature coming soon!');
        break;
        
      case 'edit':
        Alert.alert('Info', 'Edit client feature coming soon!');
        break;
    }
  };

  const renderHeader = () => (
    <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
      <View style={styles.headerContent}>
        <TouchableOpacity
          style={[styles.backButton, { backgroundColor: `${colors.text}10` }]}
          onPress={() => router.back()}
        >
          <Icon name="arrow-left" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Client Details</Text>
        <TouchableOpacity
          style={[styles.menuButton, { backgroundColor: `${colors.text}10` }]}
          onPress={() => setShowActionsModal(true)}
        >
          <Icon name="ellipsis-v" size={16} color={colors.text} />
        </TouchableOpacity>
      </View>
      {!isConnected && (
        <View style={[styles.offlineBadge, { backgroundColor: `${colors.error}20` }]}>
          <Icon name="wifi-slash" size={10} color={colors.error} />
          <Text style={[styles.offlineBadgeText, { color: colors.error, fontFamily: 'Orbitron-Regular' }]}>Offline Mode</Text>
        </View>
      )}
    </View>
  );

  const renderClientInfo = () => {
    if (!client) return null;
    
    return (
      <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
        <View style={styles.infoHeader}>
          <View style={[styles.avatar, { backgroundColor: `${colors.text}15` }]}>
            <Text style={[styles.avatarText, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
              {client.name.charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.infoHeaderText}>
            <Text style={[styles.clientName, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{client.name}</Text>
            {client.company && (
              <Text style={[styles.clientCompany, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{client.company}</Text>
            )}
          </View>
        </View>
        
        <View style={[styles.infoDivider, { backgroundColor: colors.border }]} />
        
        {client.email && (
          <TouchableOpacity style={styles.infoRow} onPress={() => Linking.openURL(`mailto:${client.email}`)}>
            <Icon name="envelope" size={14} color={colors.textMuted} style={styles.infoIcon} />
            <Text style={[styles.infoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Email:</Text>
            <Text style={[styles.infoValue, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{client.email}</Text>
          </TouchableOpacity>
        )}
        
        {client.phone && (
          <TouchableOpacity style={styles.infoRow} onPress={() => Linking.openURL(`tel:${client.phone}`)}>
            <Icon name="phone" size={14} color={colors.textMuted} style={styles.infoIcon} />
            <Text style={[styles.infoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Phone:</Text>
            <Text style={[styles.infoValue, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{client.phone}</Text>
          </TouchableOpacity>
        )}
        
        {client.address && (
          <View style={styles.infoRow}>
            <Icon name="location-dot" size={14} color={colors.textMuted} style={styles.infoIcon} />
            <Text style={[styles.infoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Address:</Text>
            <Text style={[styles.infoValue, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{client.address}</Text>
          </View>
        )}
      </View>
    );
  };

  const renderStats = () => (
    <View style={styles.statsGrid}>
      <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
        <View style={[styles.statIcon, { backgroundColor: `${colors.text}15` }]}>
          <Icon name="file-invoice" size={18} color={colors.text} />
        </View>
        <View style={styles.statInfo}>
          <Text style={[styles.statNumber, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{client?.invoice_count || 0}</Text>
          <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Invoices</Text>
        </View>
      </View>
      
      <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
        <View style={[styles.statIcon, { backgroundColor: `${colors.success}15` }]}>
          <Icon name="quote-right" size={18} color={colors.success} />
        </View>
        <View style={styles.statInfo}>
          <Text style={[styles.statNumber, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{client?.quotation_count || 0}</Text>
          <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Quotations</Text>
        </View>
      </View>
    </View>
  );

  const renderTotalCard = () => (
    <View style={[styles.totalCard, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
      <Text style={[styles.totalLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Total Spent</Text>
      <Text style={[styles.totalAmount, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
        {formatCurrency(client?.total_amount || 0)}
      </Text>
    </View>
  );

  const renderTabs = () => (
    <View style={styles.tabsContainer}>
      <TouchableOpacity 
        onPress={() => setActiveTab('invoices')} 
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
        onPress={() => setActiveTab('quotations')} 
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

  const renderInvoiceItem = (item: Invoice) => {
    const statusStyle = getStatusStyle(item.status);
    
    return (
      <TouchableOpacity 
        key={item.id} 
        style={[styles.recentItem, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]} 
        activeOpacity={0.7} 
        onPress={() => router.push({ pathname: '/invoice-detail', params: { id: item.id } })}
      >
        <View style={styles.recentItemHeader}>
          <Text style={[styles.recentItemTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>#{item.invoice_number}</Text>
          <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg, borderColor: statusStyle.border }]}>
            <Text style={[styles.statusText, { color: statusStyle.color, fontFamily: 'Orbitron-SemiBold' }]}>{item.status.toUpperCase()}</Text>
          </View>
        </View>
        <Text style={[styles.recentItemDate, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Due: {formatDate(item.due_date)}</Text>
        <View style={styles.recentItemFooter}>
          <Text style={[styles.recentItemLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Total</Text>
          <Text style={[styles.recentItemAmount, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(item.total)}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderQuotationItem = (item: Quotation) => {
    const statusStyle = getStatusStyle(item.status);
    
    return (
      <TouchableOpacity 
        key={item.id} 
        style={[styles.recentItem, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]} 
        activeOpacity={0.7} 
        onPress={() => router.push({ pathname: '/quotation-detail', params: { id: item.id } })}
      >
        <View style={styles.recentItemHeader}>
          <Text style={[styles.recentItemTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>#{item.quotation_number}</Text>
          <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg, borderColor: statusStyle.border }]}>
            <Text style={[styles.statusText, { color: statusStyle.color, fontFamily: 'Orbitron-SemiBold' }]}>{item.status.toUpperCase()}</Text>
          </View>
        </View>
        <Text style={[styles.recentItemDate, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Valid until: {formatDate(item.valid_until)}</Text>
        <View style={styles.recentItemFooter}>
          <Text style={[styles.recentItemLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Total</Text>
          <Text style={[styles.recentItemAmount, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(item.total)}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderActionsModal = () => {
    const actions = [
      { label: 'Create Invoice', icon: 'file-invoice', color: colors.text, action: 'create_invoice' },
      { label: 'Create Quotation', icon: 'quote-right', color: colors.text, action: 'create_quotation' },
      { label: 'Edit Client', icon: 'edit', color: colors.text, action: 'edit' },
      { label: 'Share Contact', icon: 'share-alt', color: colors.text, action: 'share' },
    ];
    
    return (
      <Modal
        visible={showActionsModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowActionsModal(false)}
      >
        <TouchableOpacity 
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowActionsModal(false)}
        >
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Client Actions</Text>
              <TouchableOpacity onPress={() => setShowActionsModal(false)}>
                <Icon name="times" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            
            {client && (
              <View style={[styles.modalInfo, { borderBottomColor: colors.border }]}>
                <View style={[styles.modalClientAvatar, { backgroundColor: `${colors.text}15` }]}>
                  <Text style={[styles.modalClientAvatarText, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
                    {client.name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <Text style={[styles.modalClientName, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{client.name}</Text>
                {client.company && (
                  <Text style={[styles.modalClientCompany, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{client.company}</Text>
                )}
              </View>
            )}

            <View style={styles.modalActions}>
              {actions.map((action, index) => (
                <TouchableOpacity
                  key={index}
                  style={[styles.modalActionButton, { borderBottomColor: `${colors.textMuted}20` }]}
                  onPress={() => client && handleAction(action.action)}
                >
                  <Icon name={action.icon as any} size={16} color={action.color} />
                  <Text style={[styles.modalActionText, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>
                    {action.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    );
  };

  // Show shimmer ONLY when loading and no cached data
  const showShimmer = loading && !hasInitialData;

  if (showShimmer) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
        <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
          <View style={styles.headerContent}>
            <TouchableOpacity style={[styles.backButton, { backgroundColor: `${colors.text}10` }]} onPress={() => router.back()}>
              <Icon name="arrow-left" size={20} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Client Details</Text>
            <TouchableOpacity style={[styles.menuButton, { backgroundColor: `${colors.text}10` }]}>
              <Icon name="ellipsis-v" size={16} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>
        <ScrollView 
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 80 }]}
        >
          <ShimmerInfoCard isDark={isDark} />
          <ShimmerStatsCard isDark={isDark} />
          <ShimmerTotalCard isDark={isDark} />
          <ShimmerRecentItem isDark={isDark} />
          <ShimmerRecentItem isDark={isDark} />
          <ShimmerRecentItem isDark={isDark} />
          <ShimmerRecentItem isDark={isDark} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!client) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
        <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
          <TouchableOpacity style={[styles.backButton, { backgroundColor: `${colors.text}10` }]} onPress={() => router.back()}>
            <Icon name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Client Details</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.errorContainer}>
          <Icon name="user-slash" size={60} color={colors.error} />
          <Text style={[styles.errorText, { color: colors.text, fontFamily: 'Orbitron-Regular', marginTop: 16 }]}>Client not found</Text>
          <TouchableOpacity 
            style={[styles.errorBackButton, { backgroundColor: colors.primary, marginTop: 24 }]} 
            onPress={() => router.back()}
          >
            <Text style={[styles.errorBackButtonText, { fontFamily: 'Orbitron-Bold', fontSize: 14, color: '#FFFFFF' }]}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      
      {renderNetworkAlert()}
      {renderHeader()}
      
      <Animated.ScrollView 
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 80 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.text}
          />
        }
        style={{ opacity: fadeAnim }}
      >
        {renderClientInfo()}
        {renderStats()}
        {renderTotalCard()}
        {renderTabs()}
        
        <View style={styles.recentList}>
          {activeTab === 'invoices' ? (
            invoices.length > 0 ? (
              invoices.map(item => renderInvoiceItem(item))
            ) : (
              <View style={[styles.emptyState, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
                <Icon name="file-invoice" size={40} color={colors.textMuted} />
                <Text style={[styles.emptyStateText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>No invoices found</Text>
              </View>
            )
          ) : (
            quotations.length > 0 ? (
              quotations.map(item => renderQuotationItem(item))
            ) : (
              <View style={[styles.emptyState, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
                <Icon name="quote-right" size={40} color={colors.textMuted} />
                <Text style={[styles.emptyStateText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>No quotations found</Text>
              </View>
            )
          )}
        </View>
      </Animated.ScrollView>
      
      {renderActionsModal()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  // Network Alert
  networkAlert: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    borderRadius: 7,
    borderWidth: 1,
    overflow: 'hidden',
  },
  networkAlertContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  networkAlertIcon: {
    width: 32,
    height: 32,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  networkAlertText: {
    flex: 1,
  },
  networkAlertTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 2,
  },
  networkAlertMessage: {
    fontSize: 11,
    lineHeight: 14,
  },
  networkAlertClose: {
    width: 28,
    height: 28,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 8,
    marginLeft: 16,
    gap: 4,
  },
  offlineBadgeText: {
    fontSize: 9,
    fontWeight: '500',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    fontSize: 16,
    textAlign: 'center',
  },
  errorBackButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 7,
  },
  errorBackButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  // Header
  header: {
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  menuButton: {
    width: 36,
    height: 36,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    paddingTop: 16,
    paddingHorizontal: 16,
  },
  // Info Card
  infoCard: {
    borderRadius: 7,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  infoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '700',
  },
  infoHeaderText: {
    flex: 1,
  },
  clientName: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  clientCompany: {
    fontSize: 13,
  },
  infoDivider: {
    height: 1,
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  infoIcon: {
    width: 20,
    marginRight: 8,
  },
  infoLabel: {
    fontSize: 13,
    fontWeight: '500',
    width: 60,
    marginRight: 8,
  },
  infoValue: {
    fontSize: 13,
    flex: 1,
  },
  // Stats Grid
  statsGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 7,
    padding: 12,
    borderWidth: 1,
    gap: 10,
  },
  statIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statInfo: {
    flex: 1,
  },
  statNumber: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 11,
  },
  // Total Card
  totalCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: 7,
    padding: 16,
    borderWidth: 1,
    marginBottom: 16,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  totalAmount: {
    fontSize: 20,
    fontWeight: '700',
  },
  // Tabs
  tabsContainer: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 7,
    borderWidth: 1,
  },
  tabText: {
    fontSize: 11,
    fontWeight: '600',
  },
  tabBadge: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 8,
  },
  tabBadgeText: {
    fontSize: 9,
    fontWeight: '600',
  },
  // Recent Items
  recentList: {
    gap: 10,
  },
  recentItem: {
    borderRadius: 7,
    borderWidth: 1,
    padding: 12,
  },
  recentItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  recentItemTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '600',
  },
  recentItemDate: {
    fontSize: 11,
    marginBottom: 8,
  },
  recentItemFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 0.5,
    borderTopColor: '#E5E7EB',
  },
  recentItemLabel: {
    fontSize: 11,
  },
  recentItemAmount: {
    fontSize: 14,
    fontWeight: '700',
  },
  // Empty State
  emptyState: {
    borderRadius: 7,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  emptyStateText: {
    fontSize: 12,
    marginTop: 10,
  },
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalContent: {
    borderRadius: 12,
    width: '100%',
    maxWidth: 340,
    maxHeight: '80%',
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  modalInfo: {
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  modalClientAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalClientAvatarText: {
    fontSize: 22,
    fontWeight: '700',
  },
  modalClientName: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  modalClientCompany: {
    fontSize: 12,
    textAlign: 'center',
  },
  modalActions: {
    padding: 12,
  },
  modalActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 0.5,
  },
  modalActionText: {
    fontSize: 14,
  },
});