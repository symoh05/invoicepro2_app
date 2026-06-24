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
  Animated,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Icon from 'react-native-vector-icons/FontAwesome6';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from './contexts/ThemeContext';

// Supabase configuration
const SUPABASE_URL = 'https://balpwwwsmekiwtznuqnd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_MXWTSjd8S8no2SgVip5RPw_DNhJsk6e';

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

export default function ClientDetailScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const params = useLocalSearchParams();
  const { colors, isDark } = useTheme();
  
  const [client, setClient] = useState({
    id: params.id as string || '',
    name: params.name as string || '',
    email: params.email as string || '',
    phone: params.phone as string || '',
    company: params.company as string || '',
    address: params.address as string || '',
    invoice_count: parseInt(params.invoice_count as string) || 0,
    quotation_count: parseInt(params.quotation_count as string) || 0,
    total_amount: parseFloat(params.total_amount as string) || 0,
  });
  
  const [documents, setDocuments] = useState<{
    invoices: Invoice[];
    quotations: Quotation[];
  }>({ invoices: [], quotations: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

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

  const ShimmerDocumentItem = () => (
    <View style={styles.documentItem}>
      <ShimmerLine width={36} height={36} borderRadius={8} />
      <View style={styles.documentInfo}>
        <ShimmerLine width={120} height={16} borderRadius={4} style={{ marginBottom: 4 }} />
        <ShimmerLine width={100} height={12} borderRadius={4} />
      </View>
      <ShimmerLine width={80} height={16} borderRadius={4} />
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
            fetchClientDocuments();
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

  const fetchClientDocuments = async () => {
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      setRefreshing(true);
      
      // Fetch invoices for this client
      const invoicesResponse = await fetch(
        `${SUPABASE_URL}/rest/v1/invoices?` + 
        `client_name=eq.${encodeURIComponent(client.name)}&` +
        (client.email ? `client_email=eq.${encodeURIComponent(client.email)}&` : '') +
        `select=id,invoice_number,client_name,total,status,due_date,issue_date,created_at&` +
        `order=created_at.desc`,
        {
          headers: {
            'apikey': SUPABASE_KEY,
            'Authorization': `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
          },
        }
      );

      // Fetch quotations for this client
      const quotationsResponse = await fetch(
        `${SUPABASE_URL}/rest/v1/quotations?` +
        `client_name=eq.${encodeURIComponent(client.name)}&` +
        (client.email ? `client_email=eq.${encodeURIComponent(client.email)}&` : '') +
        `select=id,quotation_number,client_name,total,status,valid_until,issue_date,created_at&` +
        `order=created_at.desc`,
        {
          headers: {
            'apikey': SUPABASE_KEY,
            'Authorization': `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
          },
        }
      );

      const invoicesData = invoicesResponse.ok ? await invoicesResponse.json() : [];
      const quotationsData = quotationsResponse.ok ? await quotationsResponse.json() : [];
      
      setDocuments({
        invoices: invoicesData || [],
        quotations: quotationsData || [],
      });
    } catch (error) {
      console.error('Error fetching client documents:', error);
      Alert.alert('Error', 'Failed to load client documents');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchClientDocuments();
  }, []);

  const formatCurrency = (amount: number) => {
    return `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2 })}`;
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString('en-KE', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'paid':
      case 'accepted':
        return colors.success;
      case 'pending':
        return colors.warning;
      case 'overdue':
        return colors.error;
      case 'rejected':
      case 'cancelled':
        return colors.error;
      case 'draft':
        return colors.textMuted;
      case 'expired':
        return colors.textMuted;
      default:
        return colors.textMuted;
    }
  };

  const isQuotationExpired = (quotation: Quotation) => {
    if (!quotation.valid_until) return false;
    const validUntil = new Date(quotation.valid_until);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return validUntil < today;
  };

  const isInvoiceOverdue = (invoice: Invoice) => {
    if (!invoice.due_date || invoice.status === 'paid') return false;
    const dueDate = new Date(invoice.due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return dueDate < today;
  };

  const renderDocumentItem = (item: Invoice | Quotation, type: 'invoice' | 'quotation') => {
    const isInvoice = type === 'invoice';
    const isOverdue = isInvoice ? isInvoiceOverdue(item as Invoice) : false;
    const isExpired = !isInvoice ? isQuotationExpired(item as Quotation) : false;
    const statusColor = getStatusColor(item.status);
    const actualStatus = isOverdue ? 'overdue' : (isExpired ? 'expired' : item.status);
    
    return (
      <TouchableOpacity
        style={[styles.documentItem, { borderBottomColor: colors.border }]}
        onPress={() => {
          router.push({
            pathname: isInvoice ? '/invoice-detail' : '/quotation-detail',
            params: { id: item.id }
          });
        }}
      >
        <View style={[styles.documentIcon, { backgroundColor: colors.cardSecondary }]}>
          <Icon 
            name={isInvoice ? 'file-invoice-dollar' : 'quote-right'} 
            size={16} 
            color={isInvoice ? colors.primary : colors.success} 
          />
        </View>
        <View style={styles.documentInfo}>
          <Text style={[styles.documentNumber, { color: colors.text }]}>
            {isInvoice ? (item as Invoice).invoice_number : (item as Quotation).quotation_number}
          </Text>
          <View style={styles.documentMeta}>
            <Text style={[styles.documentStatus, { color: statusColor }]}>
              {actualStatus.charAt(0).toUpperCase() + actualStatus.slice(1)}
              {isOverdue && ' • Overdue'}
              {isExpired && ' • Expired'}
            </Text>
            <Text style={[styles.documentDate, { color: colors.textMuted }]}>
              {isInvoice 
                ? `Due: ${formatDate((item as Invoice).due_date)}`
                : `Valid until: ${formatDate((item as Quotation).valid_until)}`
              }
            </Text>
          </View>
        </View>
        <View style={styles.documentAmountContainer}>
          <Text style={[styles.documentAmount, { color: colors.text }]}>{formatCurrency(item.total)}</Text>
          <Icon name="chevron-right" size={14} color={colors.textMuted} />
        </View>
      </TouchableOpacity>
    );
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
          <Text style={[styles.headerTitle, isSmallScreen && styles.headerTitleSmall, { color: colors.text }]}>Client Details</Text>
        </View>
        <TouchableOpacity 
          style={[styles.refreshButton, { backgroundColor: `${colors.primary}20` }]}
          onPress={fetchClientDocuments}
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

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
        {renderHeader()}
        <ScrollView 
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={[styles.clientProfileCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.clientProfileHeader}>
              <ShimmerLine width={80} height={80} borderRadius={40} />
              <View style={styles.clientProfileInfo}>
                <ShimmerLine width={200} height={24} borderRadius={6} style={{ marginBottom: 8 }} />
                <ShimmerLine width={150} height={18} borderRadius={6} style={{ marginBottom: 4 }} />
                <ShimmerLine width={180} height={18} borderRadius={6} />
              </View>
            </View>
          </View>
          
          <View style={[styles.contactInfoSection, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <ShimmerLine width={150} height={20} borderRadius={4} style={{ marginBottom: 16 }} />
            <ShimmerLine width="100%" height={40} borderRadius={8} style={{ marginBottom: 12 }} />
            <ShimmerLine width="100%" height={40} borderRadius={8} style={{ marginBottom: 12 }} />
            <ShimmerLine width="100%" height={40} borderRadius={8} />
          </View>

          <View style={styles.statisticsSection}>
            <ShimmerLine width={150} height={20} borderRadius={4} style={{ marginBottom: 16 }} />
            <View style={[styles.statisticsGrid, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.statItem}>
                <ShimmerLine width={40} height={40} borderRadius={8} style={{ marginBottom: 8 }} />
                <ShimmerLine width={60} height={24} borderRadius={4} style={{ marginBottom: 4 }} />
                <ShimmerLine width={50} height={12} borderRadius={4} />
              </View>
              <View style={styles.statItem}>
                <ShimmerLine width={40} height={40} borderRadius={8} style={{ marginBottom: 8 }} />
                <ShimmerLine width={60} height={24} borderRadius={4} style={{ marginBottom: 4 }} />
                <ShimmerLine width={50} height={12} borderRadius={4} />
              </View>
              <View style={styles.statItem}>
                <ShimmerLine width={40} height={40} borderRadius={8} style={{ marginBottom: 8 }} />
                <ShimmerLine width={80} height={24} borderRadius={4} style={{ marginBottom: 4 }} />
                <ShimmerLine width={50} height={12} borderRadius={4} />
              </View>
            </View>
          </View>

          <View style={styles.documentsSection}>
            <ShimmerLine width={100} height={20} borderRadius={4} style={{ marginBottom: 12 }} />
            <View style={[styles.documentsList, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <ShimmerDocumentItem />
              <ShimmerDocumentItem />
            </View>
          </View>

          <View style={styles.quickActionsSection}>
            <ShimmerLine width={120} height={20} borderRadius={4} style={{ marginBottom: 16 }} />
            <View style={styles.quickActionsGrid}>
              <ShimmerLine width="48%" height={80} borderRadius={12} />
              <ShimmerLine width="48%" height={80} borderRadius={12} />
            </View>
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
      
      <ScrollView 
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={fetchClientDocuments}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Client Profile Card */}
        <View style={[styles.clientProfileCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.clientProfileHeader}>
            <View style={[styles.clientModalAvatar, { backgroundColor: `${colors.primary}20` }]}>
              <Text style={[styles.clientModalAvatarText, { color: colors.primary }]}>
                {client.name.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={styles.clientProfileInfo}>
              <Text style={[styles.clientModalName, { color: colors.text }]}>{client.name}</Text>
              {client.company && (
                <Text style={[styles.clientModalCompany, { color: colors.textMuted }]}>{client.company}</Text>
              )}
              {client.total_amount > 0 && (
                <Text style={[styles.clientModalTotalAmount, { color: colors.success }]}>
                  Total Spent: {formatCurrency(client.total_amount)}
                </Text>
              )}
            </View>
          </View>
        </View>

        {/* Contact Information */}
        <View style={[styles.contactInfoSection, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Contact Information</Text>
          
          {client.email ? (
            <View style={styles.contactItem}>
              <Icon name="envelope" size={16} color={colors.primary} />
              <Text style={[styles.contactLabel, { color: colors.textMuted }]}>Email:</Text>
              <Text style={[styles.contactValue, { color: colors.text }]}>{client.email}</Text>
            </View>
          ) : null}
          
          {client.phone ? (
            <View style={styles.contactItem}>
              <Icon name="phone" size={16} color={colors.primary} />
              <Text style={[styles.contactLabel, { color: colors.textMuted }]}>Phone:</Text>
              <Text style={[styles.contactValue, { color: colors.text }]}>{client.phone}</Text>
            </View>
          ) : null}
          
          {client.address ? (
            <View style={styles.contactItem}>
              <Icon name="location-dot" size={16} color={colors.primary} />
              <Text style={[styles.contactLabel, { color: colors.textMuted }]}>Address:</Text>
              <Text style={[styles.contactValue, { color: colors.text }]}>{client.address}</Text>
            </View>
          ) : null}
        </View>

        {/* Statistics */}
        <View style={styles.statisticsSection}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Statistics</Text>
          <View style={[styles.statisticsGrid, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.statItem}>
              <Icon name="file-invoice-dollar" size={24} color={colors.primary} />
              <Text style={[styles.statNumber, { color: colors.text }]}>{client.invoice_count}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>Invoices</Text>
            </View>
            
            <View style={styles.statItem}>
              <Icon name="quote-right" size={24} color={colors.success} />
              <Text style={[styles.statNumber, { color: colors.text }]}>{client.quotation_count}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>Quotes</Text>
            </View>
            
            <View style={styles.statItem}>
              <Icon name="money-bill-wave" size={24} color="#3b82f6" />
              <Text style={[styles.statNumber, { color: colors.text }]}>{formatCurrency(client.total_amount)}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>Total Spent</Text>
            </View>
          </View>
        </View>

        {/* Invoices List */}
        {documents.invoices.length > 0 && (
          <View style={styles.documentsSection}>
            <View style={styles.documentsHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Invoices</Text>
              <TouchableOpacity onPress={() => router.push('/invoices')}>
                <Text style={[styles.viewAllText, { color: colors.primary }]}>View All</Text>
              </TouchableOpacity>
            </View>
            <View style={[styles.documentsList, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {documents.invoices.slice(0, 5).map((invoice) => (
                <View key={`invoice-${invoice.id}`}>
                  {renderDocumentItem(invoice, 'invoice')}
                </View>
              ))}
              {documents.invoices.length > 5 && (
                <TouchableOpacity 
                  style={[styles.moreDocumentsButton, { borderTopColor: colors.border }]}
                  onPress={() => router.push('/invoices')}
                >
                  <Text style={[styles.moreDocumentsText, { color: colors.primary }]}>
                    +{documents.invoices.length - 5} more invoices
                  </Text>
                  <Icon name="chevron-right" size={14} color={colors.primary} />
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* Quotations List */}
        {documents.quotations.length > 0 && (
          <View style={styles.documentsSection}>
            <View style={styles.documentsHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Quotations</Text>
              <TouchableOpacity onPress={() => router.push('/quotations')}>
                <Text style={[styles.viewAllText, { color: colors.success }]}>View All</Text>
              </TouchableOpacity>
            </View>
            <View style={[styles.documentsList, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {documents.quotations.slice(0, 5).map((quotation) => (
                <View key={`quotation-${quotation.id}`}>
                  {renderDocumentItem(quotation, 'quotation')}
                </View>
              ))}
              {documents.quotations.length > 5 && (
                <TouchableOpacity 
                  style={[styles.moreDocumentsButton, { borderTopColor: colors.border }]}
                  onPress={() => router.push('/quotations')}
                >
                  <Text style={[styles.moreDocumentsText, { color: colors.success }]}>
                    +{documents.quotations.length - 5} more quotes
                  </Text>
                  <Icon name="chevron-right" size={14} color={colors.success} />
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* No Documents State */}
        {documents.invoices.length === 0 && documents.quotations.length === 0 && (
          <View style={[styles.noDocumentsSection, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Icon name="file-circle-exclamation" size={50} color={colors.textMuted} />
            <Text style={[styles.noDocumentsTitle, { color: colors.text }]}>No Documents Yet</Text>
            <Text style={[styles.noDocumentsText, { color: colors.textMuted }]}>
              This client doesn't have any invoices or quotations yet
            </Text>
          </View>
        )}

        {/* Quick Actions */}
        <View style={styles.quickActionsSection}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Quick Actions</Text>
          <View style={styles.quickActionsGrid}>
            <TouchableOpacity 
              style={[styles.quickActionButton, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => {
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
              }}
            >
              <View style={[styles.quickActionIcon, { backgroundColor: `${colors.primary}20` }]}>
                <Icon name="file-invoice-dollar" size={20} color={colors.primary} />
              </View>
              <Text style={[styles.quickActionText, { color: colors.text }]}>Create Invoice</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.quickActionButton, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => {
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
              }}
            >
              <View style={[styles.quickActionIcon, { backgroundColor: `${colors.success}20` }]}>
                <Icon name="quote-right" size={20} color={colors.success} />
              </View>
              <Text style={[styles.quickActionText, { color: colors.text }]}>Create Quote</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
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
  scrollContent: {
    paddingBottom: 100,
  },
  clientProfileCard: {
    margin: 20,
    marginBottom: 16,
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
  },
  clientProfileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  clientProfileInfo: {
    flex: 1,
  },
  clientModalAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clientModalAvatarText: {
    fontSize: 32,
    fontWeight: '700',
  },
  clientModalName: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 4,
  },
  clientModalCompany: {
    fontSize: 16,
    marginBottom: 4,
  },
  clientModalTotalAmount: {
    fontSize: 16,
    fontWeight: '600',
  },
  contactInfoSection: {
    margin: 20,
    marginBottom: 16,
    borderRadius: 12,
    borderWidth: 1,
    padding: 20,
    gap: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  contactLabel: {
    fontSize: 14,
    minWidth: 60,
    paddingTop: 2,
  },
  contactValue: {
    fontSize: 14,
    flex: 1,
    lineHeight: 20,
  },
  statisticsSection: {
    marginHorizontal: 20,
    marginBottom: 20,
  },
  statisticsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    padding: 20,
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statNumber: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: 8,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
  },
  documentsSection: {
    marginHorizontal: 20,
    marginBottom: 20,
  },
  documentsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  viewAllText: {
    fontSize: 14,
    fontWeight: '500',
  },
  documentsList: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  documentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  documentIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  documentInfo: {
    flex: 1,
  },
  documentNumber: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 4,
  },
  documentMeta: {
    gap: 2,
  },
  documentStatus: {
    fontSize: 12,
    fontWeight: '500',
  },
  documentDate: {
    fontSize: 12,
  },
  documentAmountContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  documentAmount: {
    fontSize: 16,
    fontWeight: '600',
  },
  moreDocumentsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 8,
    borderTopWidth: 1,
  },
  moreDocumentsText: {
    fontSize: 14,
    fontWeight: '500',
  },
  noDocumentsSection: {
    margin: 20,
    borderRadius: 12,
    borderWidth: 1,
    padding: 40,
    alignItems: 'center',
    borderStyle: 'dashed',
  },
  noDocumentsTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 20,
    marginBottom: 8,
  },
  noDocumentsText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  quickActionsSection: {
    marginHorizontal: 20,
    marginBottom: 20,
  },
  quickActionsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  quickActionButton: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  quickActionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickActionText: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
});