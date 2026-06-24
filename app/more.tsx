import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  SafeAreaView,
  StatusBar,
  useWindowDimensions,
  Animated,
  Image,
  Platform,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/FontAwesome6';
import BottomNav from './components/BottomNav';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from './contexts/ThemeContext';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Cache keys
const CACHE_KEYS = {
  MORE_STATS: '@cache:more_stats',
};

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

// Shimmer Wave Component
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

export default function MoreScreen() {
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [stats, setStats] = useState({
    totalInvoices: 0,
    totalQuotations: 0,
    totalProducts: 0,
    totalClients: 0,
  });
  const [loading, setLoading] = useState(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);
  const [networkAlertType, setNetworkAlertType] = useState<'error' | 'success'>('error');
  const networkAlertAnim = useRef(new Animated.Value(0)).current;

  // Supabase configuration
  const SUPABASE_URL = 'https://balpwwwsmekiwtznuqnd.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_MXWTSjd8S8no2SgVip5RPw_DNhJsk6e';

  // App version
  const appVersion = '2.4.0';
  const buildNumber = '2026.06.04';

  // GLOBAL CACHE - persists across component remounts
  let cachedStats = {
    totalInvoices: 0,
    totalQuotations: 0,
    totalProducts: 0,
    totalClients: 0,
  };
  let cacheLoaded = false;
  let isFetching = false;
  let lastFetchTime = 0;
  const FETCH_DEBOUNCE_MS = 10000; // 10 seconds

  // Load stats from cache
  const loadFromCache = async () => {
    try {
      const cached = await AsyncStorage.getItem(CACHE_KEYS.MORE_STATS);
      if (cached) {
        const parsed = JSON.parse(cached);
        cachedStats = parsed;
        setStats(parsed);
        cacheLoaded = true;
        setLoading(false);
        console.log('✅ Loaded stats from cache');
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error loading stats from cache:', error);
      return false;
    }
  };

  // Save stats to cache
  const saveToCache = async (statsData: typeof stats) => {
    try {
      await AsyncStorage.setItem(CACHE_KEYS.MORE_STATS, JSON.stringify(statsData));
      cachedStats = statsData;
      setStats(statsData);
      console.log('💾 Saved stats to cache');
    } catch (error) {
      console.error('Error saving stats to cache:', error);
    }
  };

  // Fetch counts from Supabase
  const fetchCounts = async () => {
    if (isFetching) return;
    
    const now = Date.now();
    if (now - lastFetchTime < FETCH_DEBOUNCE_MS && cacheLoaded) {
      console.log('⏳ Skipping fetch - too soon (debounced)');
      return;
    }
    
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      if (!cacheLoaded) setLoading(false);
      return;
    }
    
    try {
      isFetching = true;
      lastFetchTime = now;
      console.log('🌐 Fetching stats from Supabase...');
      
      const invoicesResponse = await fetch(`${SUPABASE_URL}/rest/v1/invoices?select=id`, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` },
      });
      
      let invoicesCount = 0;
      if (invoicesResponse.ok) {
        const invoicesData = await invoicesResponse.json();
        invoicesCount = invoicesData.length || 0;
      }
      
      const quotesResponse = await fetch(`${SUPABASE_URL}/rest/v1/quotations?select=id`, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` },
      });
      
      let quotesCount = 0;
      if (quotesResponse.ok) {
        const quotesData = await quotesResponse.json();
        quotesCount = quotesData.length || 0;
      }

      const productsResponse = await fetch(`${SUPABASE_URL}/rest/v1/products?select=id`, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` },
      });
      
      let productsCount = 0;
      if (productsResponse.ok) {
        const productsData = await productsResponse.json();
        productsCount = productsData.length || 0;
      }

      // Get unique clients from both invoices and quotations
      const allClients = new Set();
      const allInvoices = await fetch(`${SUPABASE_URL}/rest/v1/invoices?select=client_name`, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` },
      });
      if (allInvoices.ok) {
        const invoices = await allInvoices.json();
        invoices.forEach((inv: any) => allClients.add(inv.client_name));
      }
      
      const allQuotes = await fetch(`${SUPABASE_URL}/rest/v1/quotations?select=client_name`, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` },
      });
      if (allQuotes.ok) {
        const quotes = await allQuotes.json();
        quotes.forEach((quote: any) => allClients.add(quote.client_name));
      }
      
      const newStats = {
        totalInvoices: invoicesCount,
        totalQuotations: quotesCount,
        totalProducts: productsCount,
        totalClients: allClients.size,
      };
      
      await saveToCache(newStats);
      cacheLoaded = true;
      console.log('✅ Stats fetched and cached');
    } catch (error) {
      console.error('Error fetching counts:', error);
      if (!cacheLoaded) {
        if (!isConnected) showNetworkMessage('error');
        else Alert.alert('Error', 'Failed to load data. Please check your connection.');
      }
    } finally {
      setLoading(false);
      isFetching = false;
    }
  };

  // Initialize - load from cache first
  const initialize = async () => {
    setLoading(true);
    const hasCache = await loadFromCache();
    
    if (hasCache) {
      // Background fetch
      fetchCounts();
    } else {
      // No cache - fetch from network
      await fetchCounts();
    }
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
          setTimeout(() => fetchCounts(), 1500);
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

  // Initialize on mount
  useEffect(() => {
    initialize();
  }, []);

  // On focus - refresh in background
  useFocusEffect(
    useCallback(() => {
      console.log('📍 More screen focused');
      // Only fetch if cache exists and we're online
      NetInfo.fetch().then(networkState => {
        if (networkState.isConnected && cacheLoaded) {
          fetchCounts();
        }
      });
      return () => {};
    }, [])
  );

  const handleAboutPress = () => router.push('/about-app');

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

  const menuItems = [
    { id: 'invoices', title: 'All Invoices', icon: 'file-invoice', iconColor: colors.primary, count: stats.totalInvoices, action: () => router.push('/invoices') },
    { id: 'quotations', title: 'All Quotations', icon: 'quote-right', iconColor: '#4ea8de', count: stats.totalQuotations, action: () => router.push('/quotations') },
    { id: 'products', title: 'Products', icon: 'box', iconColor: colors.warning, count: stats.totalProducts, action: () => router.push('/products') },
    { id: 'clients', title: 'Clients', icon: 'users', iconColor: colors.success, count: stats.totalClients, action: () => router.push('/clients') },
    { id: 'about', title: 'About App', icon: 'circle-info', iconColor: colors.textMuted, count: null, action: handleAboutPress },
  ];

  // Show shimmer on first load only
  const showShimmer = loading && !cacheLoaded;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      
      {renderNetworkAlert()}
      
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
        <View style={styles.headerContent}>
          <TouchableOpacity style={[styles.backButton, { backgroundColor: `${colors.text}10` }]} onPress={() => router.back()}>
            <Icon name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>More</Text>
          <View style={{ width: 36 }} />
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 80 }]}>
        {/* Business Card */}
        <View style={[styles.businessCard, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
          <View style={styles.businessRow}>
            <View style={styles.logoContainer}>
              <Image 
                source={require('../assets/images/logo1.png')} 
                style={styles.logoImage} 
                resizeMode="contain"
              />
            </View>
            <View style={styles.businessInfo}>
              <Text style={[styles.businessName, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>InvoicePro</Text>
              <View style={styles.businessBadge}>
                <Icon name="check-circle" size={12} color={colors.success} />
                <Text style={[styles.businessBadgeText, { color: colors.success, fontFamily: 'Orbitron-Medium' }]}>Active</Text>
              </View>
            </View>
          </View>
          
          <View style={[styles.statsRow, { borderTopColor: colors.border }]}>
            <View style={styles.statItem}>
              {showShimmer ? (
                <ShimmerWave width={50} height={18} isDark={isDark} />
              ) : (
                <Text style={[styles.statValue, { color: colors.primary, fontFamily: 'Orbitron-Bold' }]}>{stats.totalInvoices}</Text>
              )}
              <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Invoices</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statItem}>
              {showShimmer ? (
                <ShimmerWave width={50} height={18} isDark={isDark} />
              ) : (
                <Text style={[styles.statValue, { color: '#4ea8de', fontFamily: 'Orbitron-Bold' }]}>{stats.totalQuotations}</Text>
              )}
              <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Quotations</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statItem}>
              {showShimmer ? (
                <ShimmerWave width={50} height={18} isDark={isDark} />
              ) : (
                <Text style={[styles.statValue, { color: colors.warning, fontFamily: 'Orbitron-Bold' }]}>{stats.totalProducts}</Text>
              )}
              <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Products</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statItem}>
              {showShimmer ? (
                <ShimmerWave width={50} height={18} isDark={isDark} />
              ) : (
                <Text style={[styles.statValue, { color: colors.success, fontFamily: 'Orbitron-Bold' }]}>{stats.totalClients}</Text>
              )}
              <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Clients</Text>
            </View>
          </View>
        </View>

        {/* Menu Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted, fontFamily: 'Orbitron-SemiBold' }]}>MENU</Text>
          
          {menuItems.map((item) => (
            <TouchableOpacity 
              key={item.id} 
              style={[styles.menuItem, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]} 
              onPress={item.action}
              activeOpacity={0.7}
            >
              <View style={[styles.menuIcon, { backgroundColor: `${item.iconColor}15` }]}>
                <Icon name={item.icon} size={16} color={item.iconColor} />
              </View>
              <Text style={[styles.menuText, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{item.title}</Text>
              {item.count !== null && (
                <View style={[styles.countBadge, { backgroundColor: `${item.iconColor}10` }]}>
                  {showShimmer ? (
                    <ShimmerWave width={40} height={14} isDark={isDark} />
                  ) : (
                    <Text style={[styles.countText, { color: item.iconColor, fontFamily: 'Orbitron-Bold' }]}>{item.count}</Text>
                  )}
                </View>
              )}
              <Icon name="chevron-right" size={14} color={colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActions}>
          <Text style={[styles.quickActionsTitle, { color: colors.textMuted, fontFamily: 'Orbitron-SemiBold' }]}>QUICK ACTIONS</Text>
          <View style={styles.actionsRow}>
            <TouchableOpacity 
              style={[styles.quickActionButton, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]} 
              onPress={() => router.push('/create-invoice')}
              activeOpacity={0.7}
            >
              <View style={[styles.actionIcon, { backgroundColor: `${colors.primary}15` }]}>
                <Icon name="plus" size={16} color={colors.primary} />
              </View>
              <Text style={[styles.actionText, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>New Invoice</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.quickActionButton, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]} 
              onPress={() => router.push('/create-quotation')}
              activeOpacity={0.7}
            >
              <View style={[styles.actionIcon, { backgroundColor: `#4ea8de15` }]}>
                <Icon name="quote-right" size={16} color="#4ea8de" />
              </View>
              <Text style={[styles.actionText, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>New Quotation</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Version Info */}
        <View style={[styles.versionContainer, { backgroundColor: colors.cardSecondary, borderColor: colors.border }, !isDark && lightShadow]}>
          <Icon name="code-branch" size={14} color={colors.textMuted} />
          <Text style={[styles.versionText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
            Version {appVersion} ({buildNumber})
          </Text>
        </View>

        {/* Connection Status */}
        <View style={styles.connectionStatus}>
          <Icon name={isConnected ? "wifi" : "wifi-slash"} size={12} color={isConnected ? colors.success : colors.error} />
          <Text style={[styles.connectionText, { color: isConnected ? colors.success : colors.error, fontFamily: 'Orbitron-Regular' }]}>
            {isConnected ? 'Connected to server' : 'Offline mode'}
          </Text>
        </View>
      </ScrollView>
      
      <BottomNav />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  networkAlert: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 7,
    borderWidth: 1,
    overflow: 'hidden',
  },
  networkAlertContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
  },
  networkAlertIcon: {
    width: 32,
    height: 32,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  networkAlertText: {
    flex: 1,
  },
  networkAlertTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  networkAlertMessage: {
    fontSize: 12,
  },
  networkAlertClose: {
    width: 28,
    height: 28,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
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
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  
  // Business Card
  businessCard: {
    borderRadius: 7,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  businessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  logoContainer: {
    marginRight: 12,
  },
  logoImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  businessInfo: {
    flex: 1,
  },
  businessName: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 4,
  },
  businessBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  businessBadgeText: {
    fontSize: 12,
    fontWeight: '500',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 11,
  },
  statDivider: {
    width: 1,
    height: 30,
  },
  
  // Section
  section: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 7,
    marginBottom: 8,
    borderWidth: 1,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  menuText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
  },
  countBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    marginRight: 8,
    minWidth: 36,
    alignItems: 'center',
  },
  countText: {
    fontSize: 12,
    fontWeight: '600',
  },
  
  // Quick Actions
  quickActions: {
    marginBottom: 16,
  },
  quickActionsTitle: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  quickActionButton: {
    flex: 1,
    borderRadius: 7,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '500',
  },
  
  // Version Container
  versionContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 7,
    borderWidth: 1,
    padding: 12,
    marginBottom: 16,
  },
  versionText: {
    fontSize: 12,
  },
  
  // Connection Status
  connectionStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
    marginBottom: 8,
  },
  connectionText: {
    fontSize: 12,
  },
});