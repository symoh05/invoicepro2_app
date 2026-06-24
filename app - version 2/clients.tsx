import React, { useState, useEffect, useRef } from 'react';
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
  FlatList,
  TextInput,
  Animated,
  Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import Icon from 'react-native-vector-icons/FontAwesome6';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from './contexts/ThemeContext';

// Supabase configuration
const SUPABASE_URL = 'https://balpwwwsmekiwtznuqnd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_MXWTSjd8S8no2SgVip5RPw_DNhJsk6e';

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
  client_name: string;
  client_email: string;
  total: number;
  status: string;
  due_date: string;
  issue_date: string;
  created_at: string;
}

interface Quotation {
  id: string;
  quotation_number: string;
  client_name: string;
  client_email: string;
  total: number;
  status: string;
  valid_until: string;
  issue_date: string;
  created_at: string;
}

export default function ClientsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const { colors, isDark } = useTheme();
  
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);

  // Network state
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);
  const [networkAlertType, setNetworkAlertType] = useState<'error' | 'success'>('error');
  const networkAlertAnim = useRef(new Animated.Value(0)).current;

  // Shimmer Components
  const ShimmerLine = ({ width, height, style, borderRadius = 8 }: { width: number | string; height: number; style?: any; borderRadius?: number }) => {
    const shimmerAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(shimmerAnim, {
            toValue: 1,
            duration: 1200,
            useNativeDriver: true,
          }),
          Animated.timing(shimmerAnim, {
            toValue: 0,
            duration: 1200,
            useNativeDriver: true,
          }),
        ])
      ).start();
    }, []);

    const translateX = shimmerAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [-200, 200],
    });

    return (
      <View style={[{ width, height, backgroundColor: colors.cardSecondary, borderRadius, overflow: 'hidden' }, style]}>
        <Animated.View
          style={{
            width: '100%',
            height: '100%',
            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)',
            transform: [{ translateX }],
          }}
        />
      </View>
    );
  };

  const ShimmerClientCard = () => (
    <View style={[styles.clientCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.clientCardHeader}>
        <ShimmerLine width={48} height={48} borderRadius={24} />
        <View style={styles.clientInfo}>
          <ShimmerLine width={150} height={18} borderRadius={6} style={{ marginBottom: 4 }} />
          <ShimmerLine width={100} height={14} borderRadius={6} style={{ marginBottom: 4 }} />
          <ShimmerLine width={120} height={14} borderRadius={6} />
        </View>
        <ShimmerLine width={32} height={32} borderRadius={8} />
      </View>
      <View style={styles.clientCardBody}>
        <ShimmerLine width={200} height={14} borderRadius={4} style={{ marginBottom: 8 }} />
        <ShimmerLine width={180} height={14} borderRadius={4} style={{ marginBottom: 12 }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12 }}>
          <ShimmerLine width={80} height={12} borderRadius={4} />
          <ShimmerLine width={80} height={12} borderRadius={4} />
        </View>
      </View>
    </View>
  );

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

  // Fetch clients from invoices and quotations
  const fetchClients = async () => {
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      setRefreshing(true);
      
      // Fetch invoices
      const invoicesResponse = await fetch(`${SUPABASE_URL}/rest/v1/invoices?select=id,client_name,client_email,client_phone,client_address,total,status&order=created_at.desc`, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
        },
      });

      // Fetch quotations
      const quotationsResponse = await fetch(`${SUPABASE_URL}/rest/v1/quotations?select=id,client_name,client_email,client_phone,client_company,client_address,total,status&order=created_at.desc`, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
        },
      });

      if (invoicesResponse.ok && quotationsResponse.ok) {
        const invoicesData: Invoice[] = await invoicesResponse.json();
        const quotationsData: Quotation[] = await quotationsResponse.json();
        
        // Process and combine clients from both sources
        const clientsMap = new Map<string, Client>();
        
        // Process invoices
        invoicesData.forEach((invoice: Invoice) => {
          if (!invoice.client_name) return;
          
          const clientKey = `${invoice.client_name.toLowerCase()}-${invoice.client_email?.toLowerCase() || ''}`;
          
          if (!clientsMap.has(clientKey)) {
            clientsMap.set(clientKey, {
              id: clientKey,
              name: invoice.client_name,
              email: invoice.client_email || '',
              phone: '',
              company: '',
              address: '',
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
        });
        
        // Process quotations
        quotationsData.forEach((quotation: Quotation) => {
          if (!quotation.client_name) return;
          
          const clientKey = `${quotation.client_name.toLowerCase()}-${quotation.client_email?.toLowerCase() || ''}`;
          
          if (!clientsMap.has(clientKey)) {
            clientsMap.set(clientKey, {
              id: clientKey,
              name: quotation.client_name,
              email: quotation.client_email || '',
              phone: '',
              company: '',
              address: '',
              invoice_count: 0,
              quotation_count: 0,
              total_amount: 0,
            });
          }
          
          const client = clientsMap.get(clientKey)!;
          client.quotation_count++;
          // Update contact info if available from quotation
          if (quotation.client_phone && !client.phone) {
            client.phone = quotation.client_phone;
          }
          if (quotation.client_company && !client.company) {
            client.company = quotation.client_company;
          }
        });
        
        // Convert map to array and sort by name
        const clientsArray = Array.from(clientsMap.values()).sort((a, b) => 
          a.name.localeCompare(b.name)
        );
        
        setClients(clientsArray);
      } else {
        throw new Error(`Failed to fetch data`);
      }
    } catch (error: any) {
      console.error('Error fetching clients:', error);
      Alert.alert('Error', 'Failed to load clients');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchClients();
  }, []);

  const onRefresh = async () => {
    await fetchClients();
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
    const message = isError ? 'Check your internet connection' : 'Syncing with server...';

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
            <Text style={[styles.networkAlertTitle, { color: iconColor }]}>
              {title}
            </Text>
            <Text style={[styles.networkAlertMessage, { color: colors.textMuted }]}>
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
    <View style={[styles.header, isSmallScreen && styles.headerSmall, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
      <View style={[styles.headerContent, isSmallScreen && styles.headerContentSmall]}>
        <View style={styles.headerTitleContainer}>
          <TouchableOpacity 
            style={[styles.backButton, { backgroundColor: `${colors.primary}20` }]}
            onPress={() => router.back()}
          >
            <Icon name="chevron-left" size={20} color={colors.primary} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, isSmallScreen && styles.headerTitleSmall, { color: colors.text }]}>Clients</Text>
        </View>
        <TouchableOpacity 
          style={[styles.refreshButton, { backgroundColor: `${colors.primary}20` }]}
          onPress={onRefresh}
        >
          <Icon name="rotate" size={16} color={colors.primary} />
        </TouchableOpacity>
      </View>
      {!isConnected && (
        <View style={[styles.offlineBadge, { backgroundColor: `${colors.error}20` }]}>
          <Icon name="wifi-slash" size={10} color={colors.error} />
          <Text style={[styles.offlineBadgeText, { color: colors.error }]}>Offline Mode</Text>
        </View>
      )}
    </View>
  );

  const renderSearchBar = () => (
    <View style={[styles.searchContainer, isSmallScreen && styles.searchContainerSmall, { backgroundColor: colors.background }]}>
      <View style={[styles.searchInputContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
        <Icon name="search" size={16} color={colors.textMuted} style={styles.searchIcon} />
        <TextInput
          style={[styles.searchInput, isSmallScreen && styles.searchInputSmall, { color: colors.text }]}
          placeholder="Search clients..."
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
          clearButtonMode="while-editing"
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
      <TouchableOpacity
        style={[styles.clientCard, { backgroundColor: colors.card, borderColor: colors.border }]}
        activeOpacity={0.7}
        onPress={() => handleAction('view', item)}
        onLongPress={() => {
          setSelectedClient(item);
          setShowActionsModal(true);
        }}
      >
        <View style={styles.clientCardHeader}>
          <View style={[styles.clientAvatar, { backgroundColor: `${colors.primary}20` }]}>
            <Text style={[styles.clientAvatarText, { color: colors.primary }]}>
              {item.name.charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.clientInfo}>
            <Text style={[styles.clientName, { color: colors.text }]} numberOfLines={1}>{item.name}</Text>
            {item.company && (
              <Text style={[styles.clientCompany, { color: colors.textMuted }]} numberOfLines={1}>{item.company}</Text>
            )}
            {item.total_amount > 0 && (
              <Text style={[styles.clientTotalAmount, { color: colors.success }]}>
                {formatCurrency(item.total_amount)}
              </Text>
            )}
          </View>
          <TouchableOpacity 
            style={[styles.moreButton, { backgroundColor: colors.cardSecondary }]}
            onPress={(e) => {
              e.stopPropagation();
              setSelectedClient(item);
              setShowActionsModal(true);
            }}
          >
            <Icon name="ellipsis-vertical" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <View style={styles.clientCardBody}>
          {item.email && (
            <View style={styles.contactRow}>
              <Icon name="envelope" size={12} color={colors.textMuted} />
              <Text style={[styles.contactText, { color: colors.text }]} numberOfLines={1}>{item.email}</Text>
            </View>
          )}
          
          {item.phone && (
            <View style={styles.contactRow}>
              <Icon name="phone" size={12} color={colors.textMuted} />
              <Text style={[styles.contactText, { color: colors.text }]} numberOfLines={1}>{item.phone}</Text>
            </View>
          )}
          
          <View style={[styles.documentsRow, { borderTopColor: colors.border }]}>
            <View style={styles.documentCount}>
              <Icon name="file-invoice-dollar" size={12} color={colors.primary} />
              <Text style={[styles.documentCountText, { color: colors.textMuted }]}>{item.invoice_count} Invoices</Text>
            </View>
            <View style={styles.documentCount}>
              <Icon name="quote-right" size={12} color={colors.success} />
              <Text style={[styles.documentCountText, { color: colors.textMuted }]}>{item.quotation_count} Quotes</Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmptyState = () => (
    <View style={[styles.emptyState, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Icon name="users" size={60} color={colors.textMuted} />
      <Text style={[styles.emptyStateTitle, { color: colors.text }]}>No clients found</Text>
      <Text style={[styles.emptyStateSubtitle, { color: colors.textMuted }]}>
        {searchQuery ? 'Try changing your search criteria' : 'Create invoices or quotes to automatically add clients'}
      </Text>
      {!searchQuery && (
        <TouchableOpacity 
          style={[styles.emptyStateButton, { backgroundColor: colors.primary }]}
          onPress={() => router.push('/create-invoice')}
        >
          <Icon name="plus" size={16} color="#000000" />
          <Text style={styles.emptyStateButtonText}>Create First Invoice</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const renderActionsModal = () => {
    const actions = [
      { label: 'View Details', icon: 'eye', color: colors.primary, action: 'view' },
      { label: 'Create Invoice', icon: 'file-invoice-dollar', color: colors.primary, action: 'create_invoice' },
      { label: 'Create Quote', icon: 'quote-right', color: colors.success, action: 'create_quotation' },
      { label: 'Edit Client', icon: 'pen-to-square', color: colors.warning, action: 'edit' },
      { label: 'Share Contact', icon: 'share', color: '#3b82f6', action: 'share' },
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
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Client Actions</Text>
              <TouchableOpacity onPress={() => setShowActionsModal(false)}>
                <Icon name="times" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            
            {selectedClient && (
              <View style={[styles.modalInfo, { borderBottomColor: colors.border }]}>
                <View style={[styles.modalClientAvatar, { backgroundColor: `${colors.primary}20` }]}>
                  <Text style={[styles.modalClientAvatarText, { color: colors.primary }]}>
                    {selectedClient.name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <Text style={[styles.modalClientName, { color: colors.text }]}>{selectedClient.name}</Text>
                {selectedClient.company && (
                  <Text style={[styles.modalClientCompany, { color: colors.textMuted }]}>{selectedClient.company}</Text>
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
                  <Icon name={action.icon as any} size={18} color={action.color} />
                  <Text style={[styles.modalActionText, { color: colors.text }]}>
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

  // Filter clients based on search
  const filteredClients = clients.filter(client =>
    client.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    client.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (client.company && client.company.toLowerCase().includes(searchQuery.toLowerCase())) ||
    (client.phone && client.phone.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      
      {renderNetworkAlert()}
      {renderHeader()}
      
      <View style={styles.mainContent}>
        {renderSearchBar()}
        
        <ScrollView 
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        >
          <View style={styles.resultsHeader}>
            <Text style={[styles.resultsTitle, { color: colors.text }]}>
              {filteredClients.length} {filteredClients.length === 1 ? 'Client' : 'Clients'}
            </Text>
            {searchQuery && (
              <Text style={[styles.resultsSubtitle, { color: colors.textMuted }]}>
                Found {filteredClients.length} {filteredClients.length === 1 ? 'result' : 'results'}
              </Text>
            )}
          </View>

          {loading ? (
            <View style={styles.clientsList}>
              <ShimmerClientCard />
              <ShimmerClientCard />
              <ShimmerClientCard />
              <ShimmerClientCard />
            </View>
          ) : filteredClients.length > 0 ? (
            <FlatList
              data={filteredClients}
              renderItem={renderClientCard}
              keyExtractor={(item) => item.id}
              scrollEnabled={false}
              contentContainerStyle={styles.clientsList}
              showsVerticalScrollIndicator={false}
            />
          ) : (
            renderEmptyState()
          )}
        </ScrollView>
      </View>
      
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
    marginHorizontal: 20,
    marginTop: 12,
    marginBottom: 8,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  networkAlertContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  networkAlertIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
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
    lineHeight: 16,
  },
  networkAlertClose: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 8,
    marginLeft: 20,
    gap: 4,
  },
  offlineBadgeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  // Header Styles
  header: {
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerSmall: {
    paddingVertical: 10,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  headerContentSmall: {
    paddingHorizontal: 15,
  },
  headerTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  headerTitleSmall: {
    fontSize: 20,
  },
  refreshButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Search Bar
  searchContainer: {
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  searchContainerSmall: {
    paddingHorizontal: 15,
    paddingVertical: 10,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 12,
  },
  searchInputSmall: {
    fontSize: 13,
    paddingVertical: 10,
  },
  // Main Content
  mainContent: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  resultsHeader: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  resultsTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 4,
  },
  resultsSubtitle: {
    fontSize: 14,
  },
  // Clients List
  clientsList: {
    paddingHorizontal: 20,
    gap: 12,
  },
  // Client Card
  clientCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
  },
  clientCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  clientAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clientAvatarText: {
    fontSize: 20,
    fontWeight: '700',
  },
  clientInfo: {
    flex: 1,
  },
  clientName: {
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 2,
  },
  clientCompany: {
    fontSize: 14,
    marginBottom: 2,
  },
  clientTotalAmount: {
    fontSize: 14,
    fontWeight: '600',
  },
  moreButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clientCardBody: {
    gap: 8,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  contactText: {
    fontSize: 14,
    flex: 1,
  },
  documentsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
  },
  documentCount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  documentCountText: {
    fontSize: 13,
  },
  // Empty State
  emptyState: {
    borderRadius: 14,
    padding: 40,
    alignItems: 'center',
    marginHorizontal: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginTop: 20,
    marginBottom: 8,
  },
  emptyStateSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  emptyStateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
  },
  emptyStateButtonText: {
    color: '#000000',
    fontSize: 14,
    fontWeight: '600',
  },
  // Modal Overlay
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalContent: {
    borderRadius: 16,
    width: '100%',
    maxWidth: 400,
    maxHeight: '80%',
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  modalInfo: {
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  modalClientAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalClientAvatarText: {
    fontSize: 22,
    fontWeight: '700',
  },
  modalClientName: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  modalClientCompany: {
    fontSize: 14,
    textAlign: 'center',
  },
  modalActions: {
    padding: 16,
  },
  modalActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  modalActionText: {
    fontSize: 16,
  },
});