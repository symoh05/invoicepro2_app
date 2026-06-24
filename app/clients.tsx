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
  TextInput,
  Animated,
  Modal,
  Platform,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/FontAwesome6';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from './contexts/ThemeContext';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Supabase configuration
const SUPABASE_URL = 'https://balpwwwsmekiwtznuqnd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_MXWTSjd8S8no2SgVip5RPw_DNhJsk6e';

// Cache keys
const CACHE_KEYS = {
  CLIENTS: '@cache:clients',
};

// Light theme shadow - only for outer containers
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

// GLOBAL CACHE - persists across component remounts
let globalClients: Client[] = [];
let globalCacheLoaded = false;
let isFetchingInProgress = false;
let lastFetchTime = 0;
const FETCH_DEBOUNCE_MS = 10000;

// Shimmer Components
const ShimmerBlock = ({ width, height, isDark, style }: { width: number | string; height: number; isDark: boolean; style?: any }) => {
  const baseColor = isDark ? '#1a1c21' : '#E5E5E5';
  return (
    <View style={[{ width, height, backgroundColor: baseColor, borderRadius: 7 }, style]} />
  );
};

const ShimmerClientCard = ({ isDark }: { isDark: boolean }) => (
  <View style={[styles.clientCard, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5' }]}>
    <View style={styles.clientCardHeader}>
      <ShimmerBlock width={44} height={44} isDark={isDark} style={{ borderRadius: 22 }} />
      <View style={styles.clientInfo}>
        <ShimmerBlock width={150} height={16} isDark={isDark} style={{ marginBottom: 4 }} />
        <ShimmerBlock width={100} height={12} isDark={isDark} style={{ marginBottom: 4 }} />
        <ShimmerBlock width={80} height={12} isDark={isDark} />
      </View>
      <ShimmerBlock width={28} height={28} isDark={isDark} style={{ borderRadius: 6 }} />
    </View>
    <View style={styles.clientCardBody}>
      <View style={styles.contactRow}>
        <ShimmerBlock width={11} height={11} isDark={isDark} />
        <ShimmerBlock width={45} height={11} isDark={isDark} />
        <ShimmerBlock width={150} height={11} isDark={isDark} />
      </View>
      <View style={styles.contactRow}>
        <ShimmerBlock width={11} height={11} isDark={isDark} />
        <ShimmerBlock width={45} height={11} isDark={isDark} />
        <ShimmerBlock width={120} height={11} isDark={isDark} />
      </View>
      <View style={[styles.documentsRow, { borderTopColor: isDark ? '#333333' : '#E5E5E5', marginTop: 8, paddingTop: 8 }]}>
        <ShimmerBlock width={80} height={11} isDark={isDark} />
        <ShimmerBlock width={80} height={11} isDark={isDark} />
      </View>
    </View>
  </View>
);

export default function ClientsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  
  const [clients, setClients] = useState<Client[]>(globalClients);
  const [loading, setLoading] = useState(!globalCacheLoaded);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);

  // Network state
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);
  const [networkAlertType, setNetworkAlertType] = useState<'error' | 'success'>('error');
  const networkAlertAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // ============ CACHE FUNCTIONS ============
  
  const loadFromCache = async () => {
    try {
      const cached = await AsyncStorage.getItem(CACHE_KEYS.CLIENTS);
      if (cached) {
        const parsed = JSON.parse(cached);
        globalClients = parsed;
        setClients(parsed);
        globalCacheLoaded = true;
        setLoading(false);
        console.log('✅ Loaded clients from cache');
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error loading clients from cache:', error);
      return false;
    }
  };

  const saveToCache = async (clientsData: Client[]) => {
    try {
      await AsyncStorage.setItem(CACHE_KEYS.CLIENTS, JSON.stringify(clientsData));
      globalClients = clientsData;
      setClients(clientsData);
      console.log('💾 Saved clients to cache');
    } catch (error) {
      console.error('Error saving clients to cache:', error);
    }
  };

  // Fetch clients from Supabase
  const fetchClients = async () => {
    if (isFetchingInProgress) return;
    
    const now = Date.now();
    if (now - lastFetchTime < FETCH_DEBOUNCE_MS && globalCacheLoaded) {
      console.log('⏳ Skipping fetch - too soon (debounced)');
      return;
    }
    
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      if (!globalCacheLoaded) setLoading(false);
      return;
    }

    try {
      isFetchingInProgress = true;
      lastFetchTime = now;
      console.log('🌐 Fetching clients from Supabase...');
      
      const invoicesResponse = await fetch(`${SUPABASE_URL}/rest/v1/invoices?select=id,client_name,client_email,client_phone,client_address,total,status&order=created_at.desc`, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
        },
      });

      const quotationsResponse = await fetch(`${SUPABASE_URL}/rest/v1/quotations?select=id,client_name,client_email,client_phone,client_company,client_address,total,status&order=created_at.desc`, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
        },
      });

      if (invoicesResponse.ok && quotationsResponse.ok) {
        const invoicesData = await invoicesResponse.json();
        const quotationsData = await quotationsResponse.json();
        
        const clientsMap = new Map<string, Client>();
        
        invoicesData.forEach((invoice: any) => {
          if (!invoice.client_name) return;
          
          const clientKey = `${invoice.client_name.toLowerCase()}-${invoice.client_email?.toLowerCase() || ''}`;
          
          if (!clientsMap.has(clientKey)) {
            clientsMap.set(clientKey, {
              id: clientKey,
              name: invoice.client_name,
              email: invoice.client_email || '',
              phone: invoice.client_phone || '',
              company: '',
              address: invoice.client_address || '',
              invoice_count: 0,
              quotation_count: 0,
              total_amount: 0,
            });
          }
          
          const client = clientsMap.get(clientKey)!;
          client.invoice_count++;
          if (invoice.status === 'paid') {
            client.total_amount += parseFloat(invoice.total.toString());
          }
          if (invoice.client_phone && !client.phone) {
            client.phone = invoice.client_phone;
          }
        });
        
        quotationsData.forEach((quotation: any) => {
          if (!quotation.client_name) return;
          
          const clientKey = `${quotation.client_name.toLowerCase()}-${quotation.client_email?.toLowerCase() || ''}`;
          
          if (!clientsMap.has(clientKey)) {
            clientsMap.set(clientKey, {
              id: clientKey,
              name: quotation.client_name,
              email: quotation.client_email || '',
              phone: quotation.client_phone || '',
              company: quotation.client_company || '',
              address: quotation.client_address || '',
              invoice_count: 0,
              quotation_count: 0,
              total_amount: 0,
            });
          }
          
          const client = clientsMap.get(clientKey)!;
          client.quotation_count++;
          if (quotation.client_phone && !client.phone) {
            client.phone = quotation.client_phone;
          }
          if (quotation.client_company && !client.company) {
            client.company = quotation.client_company;
          }
        });
        
        const clientsArray = Array.from(clientsMap.values()).sort((a, b) => 
          a.name.localeCompare(b.name)
        );
        
        await saveToCache(clientsArray);
        globalCacheLoaded = true;
        console.log('✅ Clients fetched and cached');
      }
    } catch (error) {
      console.error('Error fetching clients:', error);
      if (!globalCacheLoaded) {
        Alert.alert('Error', 'Failed to load clients');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
      isFetchingInProgress = false;
    }
  };

  // Initialize - load from cache first
  const initialize = async () => {
    setLoading(true);
    const hasCache = await loadFromCache();
    
    if (hasCache) {
      // Background fetch
      fetchClients();
    } else {
      // No cache - fetch from network
      await fetchClients();
    }
  };

  // Network status monitoring
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      const newIsConnected = state.isConnected;
      
      if (newIsConnected !== isConnected) {
        if (!newIsConnected) {
          showNetworkMessage('error');
        } else {
          showNetworkMessage('success');
          setTimeout(() => {
            fetchClients();
          }, 1500);
        }
      }
      
      setIsConnected(newIsConnected);
    });

    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();

    return () => unsubscribe();
  }, [isConnected]);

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

  // Initialize on mount
  useEffect(() => {
    initialize();
  }, []);

  // On focus - refresh in background
  useFocusEffect(
    useCallback(() => {
      console.log('📍 Clients screen focused');
      NetInfo.fetch().then(networkState => {
        if (networkState.isConnected && globalCacheLoaded) {
          fetchClients();
        }
      });
      return () => {};
    }, [])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchClients();
    setRefreshing(false);
  };

  const formatCurrency = (amount: number) => {
    return `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2 })}`;
  };

  const handleAction = async (action: string, client: Client) => {
    setShowActionsModal(false);
    
    switch (action) {
      case 'view':
        router.push({
          pathname: '/client-detail',
          params: {
            id: client.id,
            name: client.name,
            email: client.email,
            phone: client.phone,
            company: client.company,
            address: client.address,
            invoice_count: client.invoice_count.toString(),
            quotation_count: client.quotation_count.toString(),
            total_amount: client.total_amount.toString(),
          }
        });
        break;
        
      case 'edit':
        Alert.alert('Info', 'Edit client feature coming soon!');
        break;
        
      case 'create_invoice':
        router.push({
          pathname: '/create-invoice',
          params: {
            clientName: client.name,
            clientEmail: client.email,
            clientPhone: client.phone,
            clientCompany: client.company,
            clientAddress: client.address,
          }
        });
        break;
        
      case 'create_quotation':
        router.push({
          pathname: '/create-quotation',
          params: {
            clientName: client.name,
            clientEmail: client.email,
            clientPhone: client.phone,
            clientCompany: client.company,
            clientAddress: client.address,
          }
        });
        break;
        
      case 'share':
        Alert.alert('Info', 'Share client feature coming soon!');
        break;
    }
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

  const renderHeader = () => (
    <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
      <View style={styles.headerContent}>
        <TouchableOpacity 
          style={[styles.backButton, { backgroundColor: `${colors.text}10` }]}
          onPress={() => router.back()}
        >
          <Icon name="arrow-left" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Clients</Text>
        <TouchableOpacity 
          style={[styles.refreshButton, { backgroundColor: `${colors.text}10` }]}
          onPress={onRefresh}
        >
          <Icon name="rotate" size={16} color={colors.text} />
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

  const renderSearchBar = () => (
    <View style={[styles.searchContainer, { backgroundColor: colors.background }]}>
      <View style={[styles.searchInputContainer, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
        <Icon name="search" size={16} color={colors.textMuted} style={styles.searchIcon} />
        <TextInput
          style={[styles.searchInput, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}
          placeholder="Search clients by name, email or company..."
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Icon name="times" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const renderClientCard = ({ item }: { item: Client }) => {
    return (
      <View style={[styles.clientCard, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => handleAction('view', item)}
          style={styles.clientCardTouchable}
        >
          <View style={styles.clientCardHeader}>
            <View style={[styles.clientAvatar, { backgroundColor: `${colors.text}15` }]}>
              <Text style={[styles.clientAvatarText, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
                {item.name.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={styles.clientInfo}>
              <Text style={[styles.clientName, { color: colors.text, fontFamily: 'Orbitron-Bold' }]} numberOfLines={1}>{item.name}</Text>
              {item.company && (
                <Text style={[styles.clientCompany, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]} numberOfLines={1}>{item.company}</Text>
              )}
              {item.total_amount > 0 && (
                <Text style={[styles.clientTotalAmount, { color: colors.success, fontFamily: 'Orbitron-SemiBold' }]}>
                  {formatCurrency(item.total_amount)}
                </Text>
              )}
            </View>
          </View>

          <View style={styles.clientCardBody}>
            {item.email && (
              <View style={styles.contactRow}>
                <Icon name="envelope" size={12} color={colors.textMuted} />
                <Text style={[styles.contactLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Email:</Text>
                <Text style={[styles.contactText, { color: colors.text, fontFamily: 'Orbitron-Regular' }]} numberOfLines={1}>{item.email}</Text>
              </View>
            )}
            
            {item.phone && (
              <View style={styles.contactRow}>
                <Icon name="phone" size={12} color={colors.textMuted} />
                <Text style={[styles.contactLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Phone:</Text>
                <Text style={[styles.contactText, { color: colors.text, fontFamily: 'Orbitron-Regular' }]} numberOfLines={1}>{item.phone}</Text>
              </View>
            )}
            
            <View style={[styles.documentsRow, { borderTopColor: colors.border }]}>
              <View style={styles.documentCount}>
                <Icon name="file-invoice" size={12} color={colors.textMuted} />
                <Text style={[styles.documentCountText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{item.invoice_count} Invoices</Text>
              </View>
              <View style={styles.documentCount}>
                <Icon name="quote-right" size={12} color={colors.textMuted} />
                <Text style={[styles.documentCountText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{item.quotation_count} Quotes</Text>
              </View>
            </View>
          </View>
        </TouchableOpacity>
        
        {/* Menu Icon at top right of each card */}
        <TouchableOpacity 
          style={[styles.menuButton, { backgroundColor: `${colors.text}10` }]}
          onPress={() => {
            setSelectedClient(item);
            setShowActionsModal(true);
          }}
        >
          <Icon name="ellipsis-v" size={16} color={colors.textMuted} />
        </TouchableOpacity>
      </View>
    );
  };

  const renderEmptyState = () => (
    <View style={[styles.emptyState, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
      <Icon name="users" size={50} color={colors.textMuted} />
      <Text style={[styles.emptyStateTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>No clients found</Text>
      <Text style={[styles.emptyStateSubtitle, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
        {searchQuery ? 'Try changing your search criteria' : 'Create invoices or quotes to automatically add clients'}
      </Text>
      {!searchQuery && (
        <TouchableOpacity
          style={[styles.emptyStateButton, { backgroundColor: colors.primary }]}
          onPress={() => router.push('/create-invoice')}
        >
          <Icon name="plus" size={14} color={isDark ? '#000000' : '#FFFFFF'} />
          <Text style={[styles.emptyStateButtonText, { fontFamily: 'Orbitron-Bold', color: isDark ? '#000000' : '#FFFFFF' }]}>
            Create First Invoice
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const renderActionsModal = () => {
    const actions = [
      { label: 'View Details', icon: 'eye', color: colors.text, action: 'view' },
      { label: 'Create Invoice', icon: 'file-invoice', color: colors.text, action: 'create_invoice' },
      { label: 'Create Quote', icon: 'quote-right', color: colors.text, action: 'create_quotation' },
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
            
            {selectedClient && (
              <View style={[styles.modalInfo, { borderBottomColor: colors.border }]}>
                <View style={[styles.modalClientAvatar, { backgroundColor: `${colors.text}15` }]}>
                  <Text style={[styles.modalClientAvatarText, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
                    {selectedClient.name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <Text style={[styles.modalClientName, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{selectedClient.name}</Text>
                {selectedClient.company && (
                  <Text style={[styles.modalClientCompany, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{selectedClient.company}</Text>
                )}
              </View>
            )}

            <View style={styles.modalActions}>
              {actions.map((action, index) => (
                <TouchableOpacity
                  key={index}
                  style={[styles.modalActionButton, { borderBottomColor: `${colors.textMuted}20` }]}
                  onPress={() => selectedClient && handleAction(action.action, selectedClient)}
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

  const filteredClients = clients.filter(client =>
    client.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    client.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (client.company && client.company.toLowerCase().includes(searchQuery.toLowerCase())) ||
    (client.phone && client.phone.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  // Show shimmer on first load only
  const showShimmer = loading && !globalCacheLoaded;

  if (showShimmer) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
        <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
          <View style={styles.headerContent}>
            <TouchableOpacity style={[styles.backButton, { backgroundColor: `${colors.text}10` }]} onPress={() => router.back()}>
              <Icon name="arrow-left" size={20} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Clients</Text>
            <TouchableOpacity style={[styles.refreshButton, { backgroundColor: `${colors.text}10` }]} onPress={onRefresh}>
              <Icon name="rotate" size={16} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>
        
        <View style={[styles.searchContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.searchInputContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Icon name="search" size={16} color={colors.textMuted} style={styles.searchIcon} />
            <TextInput
              style={[styles.searchInput, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}
              placeholder="Search clients..."
              placeholderTextColor={colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              editable={false}
            />
          </View>
        </View>
        
        <ScrollView 
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 80 }]}
        >
          <View style={styles.resultsHeader}>
            <ShimmerBlock width={100} height={16} isDark={isDark} />
            <ShimmerBlock width={80} height={11} isDark={isDark} style={{ marginTop: 4 }} />
          </View>
          
          <View style={styles.clientsList}>
            <ShimmerClientCard isDark={isDark} />
            <ShimmerClientCard isDark={isDark} />
            <ShimmerClientCard isDark={isDark} />
            <ShimmerClientCard isDark={isDark} />
            <ShimmerClientCard isDark={isDark} />
            <ShimmerClientCard isDark={isDark} />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      
      {renderNetworkAlert()}
      {renderHeader()}
      {renderSearchBar()}
      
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
        <View style={styles.resultsHeader}>
          <Text style={[styles.resultsTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
            {filteredClients.length} {filteredClients.length === 1 ? 'Client' : 'Clients'}
          </Text>
          {searchQuery && (
            <Text style={[styles.resultsSubtitle, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
              Found {filteredClients.length} {filteredClients.length === 1 ? 'result' : 'results'}
            </Text>
          )}
        </View>

        {filteredClients.length > 0 ? (
          <View style={styles.clientsList}>
            {filteredClients.map((client) => (
              <View key={client.id}>
                {renderClientCard({ item: client })}
              </View>
            ))}
          </View>
        ) : (
          renderEmptyState()
        )}
      </Animated.ScrollView>
      
      {renderActionsModal()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  // Network Alert Styles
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
  // Header Styles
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
  refreshButton: {
    width: 36,
    height: 36,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Search Bar
  searchContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 7,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 10,
  },
  // Main Content
  scrollContent: {
    paddingHorizontal: 16,
  },
  resultsHeader: {
    marginBottom: 12,
  },
  resultsTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 2,
  },
  resultsSubtitle: {
    fontSize: 12,
  },
  // Clients List
  clientsList: {
    gap: 10,
  },
  // Client Card
  clientCard: {
    borderRadius: 7,
    borderWidth: 1,
    position: 'relative',
  },
  clientCardTouchable: {
    padding: 12,
  },
  menuButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 32,
    height: 32,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  clientCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  clientAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clientAvatarText: {
    fontSize: 18,
    fontWeight: '700',
  },
  clientInfo: {
    flex: 1,
  },
  clientName: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  clientCompany: {
    fontSize: 12,
    marginBottom: 2,
  },
  clientTotalAmount: {
    fontSize: 12,
    fontWeight: '600',
  },
  clientCardBody: {
    gap: 6,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  contactLabel: {
    fontSize: 11,
    fontWeight: '500',
    width: 45,
  },
  contactText: {
    fontSize: 11,
    flex: 1,
  },
  documentsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    marginTop: 4,
    borderTopWidth: 0.5,
  },
  documentCount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  documentCountText: {
    fontSize: 11,
  },
  // Empty State
  emptyState: {
    borderRadius: 7,
    padding: 30,
    alignItems: 'center',
    marginTop: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  emptyStateTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 6,
  },
  emptyStateSubtitle: {
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 18,
  },
  emptyStateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 7,
  },
  emptyStateButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  // Modal Overlay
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