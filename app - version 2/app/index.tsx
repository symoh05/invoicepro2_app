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
  Modal,
  TextInput,
  Animated,
  ActivityIndicator,
  Image,
  Share,
} from 'react-native';
import { useRouter } from 'expo-router';
import Icon from 'react-native-vector-icons/FontAwesome6';
import BottomNav from './components/BottomNav';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from './contexts/ThemeContext';

// Supabase configuration
const SUPABASE_URL = 'https://balpwwwsmekiwtznuqnd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_MXWTSjd8S8no2SgVip5RPw_DNhJsk6e';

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

export default function DashboardScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const { colors, isDark, toggleTheme } = useTheme();
  
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState<{
    type: 'invoice' | 'quotation';
    data: Invoice | Quotation;
  } | null>(null);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [stats, setStats] = useState({
    totalInvoices: 0,
    totalQuotations: 0,
    monthlyRevenue: 0,
    totalProducts: 0,
    totalClients: 0,
  });

  // Network state
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);
  const [networkAlertType, setNetworkAlertType] = useState<'error' | 'success'>('error');
  const networkAlertAnim = useRef(new Animated.Value(0)).current;

  // Search results state
  const [searchResults, setSearchResults] = useState<{
    invoices: Invoice[];
    quotations: Quotation[];
  }>({ invoices: [], quotations: [] });

  // Delete modal state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{
    type: 'invoice' | 'quotation';
    id: string;
    number: string;
    clientName: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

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
            fetchData();
          }, 1500);
        }
      }
      
      setIsConnected(newIsConnected);
    });

    return () => unsubscribe();
  }, [isConnected]);

  // Update search results when search query changes
  useEffect(() => {
    if (searchQuery.length > 0) {
      const filteredInvoices = invoices.filter(invoice =>
        invoice.invoice_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
        invoice.client_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (invoice.client_email && invoice.client_email.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (invoice.client_company && invoice.client_company.toLowerCase().includes(searchQuery.toLowerCase()))
      );

      const filteredQuotations = quotations.filter(quotation =>
        quotation.quotation_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
        quotation.client_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (quotation.client_email && quotation.client_email.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (quotation.client_company && quotation.client_company.toLowerCase().includes(searchQuery.toLowerCase()))
      );

      setSearchResults({
        invoices: filteredInvoices,
        quotations: filteredQuotations,
      });
    }
  }, [searchQuery, invoices, quotations]);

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

  const fetchData = async () => {
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      setRefreshing(true);
      
      const invoicesResponse = await fetch(`${SUPABASE_URL}/rest/v1/invoices?select=*&order=created_at.desc&limit=50`, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
        },
      });

      const quotationsResponse = await fetch(`${SUPABASE_URL}/rest/v1/quotations?select=*&order=created_at.desc&limit=50`, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
        },
      });

      if (invoicesResponse.ok && quotationsResponse.ok) {
        const invoicesData = await invoicesResponse.json();
        const quotationsData = await quotationsResponse.json();
        
        setInvoices(invoicesData || []);
        setQuotations(quotationsData || []);
        
        const totalInvoices = invoicesData.length;
        const totalQuotations = quotationsData.length;
        
        const currentMonth = new Date().getMonth();
        const currentYear = new Date().getFullYear();
        const monthlyRevenue = invoicesData
          .filter((inv: Invoice) => {
            const invDate = new Date(inv.created_at);
            return invDate.getMonth() === currentMonth && 
                   invDate.getFullYear() === currentYear &&
                   inv.status === 'paid';
          })
          .reduce((sum: number, inv: Invoice) => sum + inv.total, 0);

        let totalProducts = 0;
        try {
          const productsCount = await fetch(`${SUPABASE_URL}/rest/v1/products?select=count`, {
            headers: {
              'apikey': SUPABASE_KEY,
              'Authorization': `Bearer ${SUPABASE_KEY}`,
              'Prefer': 'count=exact',
            },
          });
          
          if (productsCount.ok) {
            const countHeader = productsCount.headers.get('content-range');
            if (countHeader) {
              const match = countHeader.match(/\/(\d+)/);
              if (match) totalProducts = parseInt(match[1]);
            }
          }
        } catch (error) {
          console.log('No products table or error:', error);
        }

        const allClients = [
          ...invoicesData.map((inv: Invoice) => inv.client_name),
          ...quotationsData.map((quote: Quotation) => quote.client_name)
        ];
        const uniqueClients = [...new Set(allClients)].length;

        setStats({
          totalInvoices,
          totalQuotations,
          monthlyRevenue,
          totalProducts,
          totalClients: uniqueClients,
        });
      } else {
        throw new Error(`Server error: ${invoicesResponse.status}`);
      }

    } catch (error: any) {
      console.error('Fetch error:', error);
      
      if (error.message.includes('Network request failed') || !isConnected) {
        showNetworkMessage('error');
      } else {
        Alert.alert('Database Error', 'Failed to load data. Please try again.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const onRefresh = async () => {
    if (!isConnected) {
      showNetworkMessage('error');
      setRefreshing(false);
      return;
    }
    await fetchData();
  };

  const openDeleteConfirmation = (type: 'invoice' | 'quotation', id: string, number: string, clientName: string) => {
    setItemToDelete({ type, id, number, clientName });
    setShowDeleteModal(true);
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;
    
    setDeleting(true);
    try {
      const table = itemToDelete.type === 'invoice' ? 'invoices' : 'quotations';
      const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${itemToDelete.id}`, {
        method: 'DELETE',
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        if (itemToDelete.type === 'invoice') {
          setInvoices(prev => prev.filter(inv => inv.id !== itemToDelete.id));
        } else {
          setQuotations(prev => prev.filter(quote => quote.id !== itemToDelete.id));
        }
        Alert.alert('Success', `${itemToDelete.type === 'invoice' ? 'Invoice' : 'Quotation'} deleted successfully.`);
        fetchData();
      } else {
        throw new Error('Failed to delete');
      }
    } catch (error) {
      console.error('Delete error:', error);
      Alert.alert('Error', 'Failed to delete. Please try again.');
    } finally {
      setDeleting(false);
      setShowDeleteModal(false);
      setItemToDelete(null);
    }
  };

  const handleShare = async (type: 'invoice' | 'quotation', data: Invoice | Quotation) => {
    setShowActionsModal(false);
    try {
      const shareContent = {
        title: type === 'invoice' ? `Invoice ${data.invoice_number}` : `Quotation ${data.quotation_number}`,
        message: `${type === 'invoice' ? 'Invoice' : 'Quotation'} ${type === 'invoice' ? (data as Invoice).invoice_number : (data as Quotation).quotation_number}\nClient: ${data.client_name}\nAmount: ${formatCurrency(data.total)}`,
      };
      await Share.share(shareContent);
    } catch (error) {
      Alert.alert('Error', 'Failed to share');
    }
  };

  const formatCurrency = (amount: number) => {
    return `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2 })}`;
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'paid':
      case 'accepted':
        return { color: colors.success, bg: `${colors.success}20` };
      case 'pending':
        return { color: colors.warning, bg: `${colors.warning}20` };
      case 'overdue':
        return { color: colors.error, bg: `${colors.error}20` };
      case 'rejected':
      case 'cancelled':
        return { color: colors.error, bg: `${colors.error}20` };
      case 'draft':
        return { color: colors.textMuted, bg: `${colors.textMuted}20` };
      case 'expired':
        return { color: colors.textMuted, bg: `${colors.textMuted}20` };
      default:
        return { color: colors.textMuted, bg: `${colors.textMuted}20` };
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-KE', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const getDaysUntilDue = (dueDate: string | Date) => {
    const now = new Date();
    const due = new Date(dueDate);
    const diffTime = due.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  const isInvoiceOverdue = (invoice: Invoice) => {
    if (invoice.status === 'paid') return false;
    const daysUntilDue = getDaysUntilDue(invoice.due_date);
    return daysUntilDue < 0;
  };

  const isQuotationExpired = (quotation: Quotation) => {
    const validUntil = new Date(quotation.valid_until);
    const today = new Date();
    return validUntil < today;
  };

  const recentInvoices = invoices.slice(0, 5);
  const recentQuotations = quotations.slice(0, 5);

  const statsData = [
    { 
      icon: 'file-invoice-dollar', 
      color: colors.primary, 
      bgColor: `${colors.primary}20`,
      number: stats.totalInvoices.toString(), 
      label: 'Total Invoices',
      onPress: () => router.push('/invoices')
    },
    { 
      icon: 'quote-right', 
      color: colors.success, 
      bgColor: `${colors.success}20`,
      number: stats.totalQuotations.toString(), 
      label: 'Total Quotes',
      onPress: () => router.push('/quotations')
    },
    { 
      icon: 'money-bill-wave', 
      color: colors.info, 
      bgColor: `${colors.info}20`,
      number: formatCurrency(stats.monthlyRevenue), 
      label: 'Revenue',
      onPress: () => router.push('/invoices')
    },
    { 
      icon: 'box', 
      color: '#8b5cf6', 
      bgColor: 'rgba(139, 92, 246, 0.1)',
      number: stats.totalProducts.toString(), 
      label: 'Products',
      onPress: () => router.push('/products')
    },
  ];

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
      <View style={[{ width, height, backgroundColor: isDark ? '#1a1c21' : '#E5E5E5', borderRadius, overflow: 'hidden' }, style]}>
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

  const ShimmerStatsCard = () => (
    <View style={styles.statCardWrapper}>
      <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <ShimmerLine width={44} height={44} borderRadius={12} />
        <View style={styles.statInfo}>
          <ShimmerLine width={80} height={20} style={{ marginBottom: 4 }} borderRadius={4} />
          <ShimmerLine width={100} height={13} borderRadius={4} />
        </View>
      </View>
    </View>
  );

  const ShimmerInvoiceCard = () => (
    <View style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.itemCardHeader}>
        <View style={styles.itemHeaderLeft}>
          <ShimmerLine width={80} height={24} borderRadius={12} />
          <ShimmerLine width={100} height={20} borderRadius={8} />
        </View>
        <ShimmerLine width={32} height={32} borderRadius={8} />
      </View>
      <View style={styles.itemCardBody}>
        <View style={styles.itemInfoRow}>
          <ShimmerLine width={16} height={12} borderRadius={4} />
          <ShimmerLine width={120} height={16} borderRadius={4} />
        </View>
        <View style={styles.clientRow}>
          <ShimmerLine width={14} height={14} borderRadius={4} />
          <ShimmerLine width={150} height={20} borderRadius={4} />
        </View>
        <View style={styles.itemDetailsGrid}>
          <View style={styles.detailItem}>
            <ShimmerLine width={50} height={12} borderRadius={4} />
            <ShimmerLine width={80} height={12} borderRadius={4} />
          </View>
          <View style={styles.detailItem}>
            <ShimmerLine width={40} height={12} borderRadius={4} />
            <ShimmerLine width={80} height={12} borderRadius={4} />
          </View>
        </View>
        <View style={[styles.amountRow, { borderTopColor: colors.border }]}>
          <ShimmerLine width={80} height={16} borderRadius={4} />
          <ShimmerLine width={120} height={24} borderRadius={4} />
        </View>
      </View>
    </View>
  );

  const ShimmerQuotationCard = () => (
    <View style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.itemCardHeader}>
        <View style={styles.itemHeaderLeft}>
          <ShimmerLine width={80} height={24} borderRadius={12} />
          <ShimmerLine width={100} height={20} borderRadius={8} />
        </View>
        <ShimmerLine width={32} height={32} borderRadius={8} />
      </View>
      <View style={styles.itemCardBody}>
        <View style={styles.itemInfoRow}>
          <ShimmerLine width={16} height={12} borderRadius={4} />
          <ShimmerLine width={120} height={16} borderRadius={4} />
        </View>
        <View style={styles.clientRow}>
          <ShimmerLine width={14} height={14} borderRadius={4} />
          <ShimmerLine width={150} height={20} borderRadius={4} />
        </View>
        <View style={styles.itemDetailsGrid}>
          <View style={styles.detailItem}>
            <ShimmerLine width={50} height={12} borderRadius={4} />
            <ShimmerLine width={80} height={12} borderRadius={4} />
          </View>
          <View style={styles.detailItem}>
            <ShimmerLine width={60} height={12} borderRadius={4} />
            <ShimmerLine width={80} height={12} borderRadius={4} />
          </View>
        </View>
        <View style={[styles.amountRow, { borderTopColor: colors.border }]}>
          <ShimmerLine width={80} height={16} borderRadius={4} />
          <ShimmerLine width={120} height={24} borderRadius={4} />
        </View>
      </View>
    </View>
  );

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

  const DeleteModal = () => (
    <Modal
      visible={showDeleteModal}
      transparent
      animationType="fade"
      onRequestClose={() => setShowDeleteModal(false)}
    >
      <TouchableOpacity 
        style={styles.deleteModalOverlay}
        activeOpacity={1}
        onPress={() => setShowDeleteModal(false)}
      >
        <View style={[styles.deleteModalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.deleteModalHeader}>
            <View style={styles.deleteModalIcon}>
              <Icon name="trash" size={40} color={colors.error} />
            </View>
            <Text style={[styles.deleteModalTitle, { color: colors.text }]}>
              Delete {itemToDelete?.type === 'invoice' ? 'Invoice' : 'Quotation'}
            </Text>
            <Text style={[styles.deleteModalSubtitle, { color: colors.textMuted }]}>
              This action cannot be undone
            </Text>
          </View>

          <View style={styles.deleteModalInfo}>
            <View style={[styles.deleteModalItemInfo, { backgroundColor: colors.cardSecondary }]}>
              <View style={[styles.deleteModalItemIcon, { backgroundColor: `${colors.error}20` }]}>
                <Icon 
                  name={itemToDelete?.type === 'invoice' ? 'file-invoice' : 'file-contract'} 
                  size={24} 
                  color={colors.error} 
                />
              </View>
              <View style={styles.deleteModalItemDetails}>
                <Text style={[styles.deleteModalItemNumber, { color: colors.text }]}>{itemToDelete?.number}</Text>
                <Text style={[styles.deleteModalClient, { color: colors.textMuted }]}>{itemToDelete?.clientName}</Text>
              </View>
            </View>
            
            <View style={[styles.deleteModalWarning, { backgroundColor: `${colors.warning}20` }]}>
              <Icon name="exclamation-triangle" size={16} color={colors.warning} />
              <Text style={[styles.deleteModalWarningText, { color: colors.warning }]}>
                All data associated with this {itemToDelete?.type === 'invoice' ? 'invoice' : 'quotation'} will be permanently removed.
              </Text>
            </View>
          </View>

          <View style={styles.deleteModalActions}>
            <TouchableOpacity
              style={[styles.deleteModalButton, styles.deleteModalCancelButton, { borderColor: colors.border }]}
              onPress={() => setShowDeleteModal(false)}
            >
              <Text style={[styles.deleteModalCancelText, { color: colors.textMuted }]}>Cancel</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={[styles.deleteModalButton, styles.deleteModalDeleteButton, { backgroundColor: colors.error }]}
              onPress={handleDelete}
              disabled={deleting}
            >
              {deleting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Icon name="trash" size={16} color="#FFFFFF" style={{ marginRight: 8 }} />
                  <Text style={styles.deleteModalDeleteText}>Delete</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );

  const renderHeader = () => (
    <View style={[styles.header, isSmallScreen && styles.headerSmall, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
      <View style={[styles.headerContent, isSmallScreen && styles.headerContentSmall]}>
        <View style={styles.logo}>
          <Image 
            source={require('../assets/images/logo1.png')} 
            style={styles.logoImage}
            resizeMode="contain"
          />
          <Text style={[styles.logoText, isSmallScreen && styles.logoTextSmall, { color: colors.text }]}>InvoicePro</Text>
          {!isConnected && (
            <View style={styles.offlineBadge}>
              <Icon name="wifi-slash" size={10} color={colors.error} />
              <Text style={[styles.offlineBadgeText, { color: colors.error }]}>Offline</Text>
            </View>
          )}
        </View>
        <View style={[styles.headerActions, isSmallScreen && styles.headerActionsSmall]}>
          <TouchableOpacity 
            style={[styles.iconButton, isSmallScreen && styles.iconButtonSmall, { backgroundColor: `${colors.primary}20` }]}
            onPress={toggleTheme}
          >
            <Icon name={isDark ? "sun" : "moon"} size={isSmallScreen ? 16 : 18} color={colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.iconButton, isSmallScreen && styles.iconButtonSmall, { backgroundColor: `${colors.primary}20` }]}
            onPress={() => router.push('/products')}
          >
            <Icon name="box" size={isSmallScreen ? 16 : 18} color={colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.iconButton, isSmallScreen && styles.iconButtonSmall, { backgroundColor: `${colors.primary}20` }]}
            onPress={() => router.push('/create-options')}
          >
            <Icon name="plus" size={isSmallScreen ? 16 : 18} color={colors.primary} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  const renderSearchBar = () => (
    <View style={[styles.searchContainer, isSmallScreen && styles.searchContainerSmall, { backgroundColor: colors.background }]}>
      <View style={[styles.searchInputContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
        <Icon name="search" size={16} color={colors.textMuted} style={styles.searchIcon} />
        <TextInput
          style={[styles.searchInput, isSmallScreen && styles.searchInputSmall, { color: colors.text }]}
          placeholder="Search invoices & quotes..."
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={(text) => {
            setSearchQuery(text);
            setShowSearchResults(text.length > 0);
          }}
          clearButtonMode="while-editing"
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => {
            setSearchQuery('');
            setShowSearchResults(false);
          }}>
            <Icon name="times" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const renderStats = () => (
    <View style={[styles.statsGrid, { gap: isSmallScreen ? 10 : 12 }]}>
      {statsData.map((stat, index) => (
        <View key={index} style={styles.statCardWrapper}>
          <TouchableOpacity
            style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            activeOpacity={0.7}
            onPress={stat.onPress}
          >
            <View style={[styles.statIcon, { backgroundColor: stat.bgColor }]}>
              <Icon name={stat.icon as any} size={isSmallScreen ? 16 : 18} color={stat.color} />
            </View>
            <View style={styles.statInfo}>
              <Text style={[styles.statNumber, isSmallScreen && styles.statNumberSmall, { color: colors.text }]}>
                {stat.number}
              </Text>
              <Text style={[styles.statLabel, isSmallScreen && styles.statLabelSmall, { color: colors.textMuted }]}>
                {stat.label}
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      ))}
    </View>
  );

  const InvoiceItemComponent = ({ invoice }: { invoice: Invoice }) => {
    const isOverdue = isInvoiceOverdue(invoice);
    const actualStatus = isOverdue ? 'overdue' : invoice.status;
    const statusColor = getStatusColor(actualStatus);
    const daysUntilDue = getDaysUntilDue(invoice.due_date);

    return (
      <TouchableOpacity
        style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.border }]}
        activeOpacity={0.7}
        onPress={() => router.push({ pathname: '/invoice-detail', params: { id: invoice.id } })}
      >
        <View style={styles.itemCardHeader}>
          <View style={styles.itemHeaderLeft}>
            <View style={[styles.statusBadge, { backgroundColor: statusColor.bg }]}>
              <Text style={[styles.statusText, { color: statusColor.color }]}>
                {actualStatus.charAt(0).toUpperCase() + actualStatus.slice(1)}
              </Text>
            </View>
            {isOverdue && (
              <View style={[styles.overdueBadge, { backgroundColor: `${colors.error}20` }]}>
                <Icon name="exclamation-circle" size={10} color={colors.error} />
                <Text style={[styles.overdueText, { color: colors.error }]}>{Math.abs(daysUntilDue)} days overdue</Text>
              </View>
            )}
          </View>
          <TouchableOpacity 
            style={[styles.moreButton, { backgroundColor: `${colors.textMuted}20` }]}
            onPress={(e) => {
              e.stopPropagation();
              setSelectedItem({ type: 'invoice', data: invoice });
              setShowActionsModal(true);
            }}
          >
            <Icon name="ellipsis-vertical" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <View style={styles.itemCardBody}>
          <View style={styles.itemInfoRow}>
            <Icon name="hashtag" size={12} color={colors.textMuted} />
            <Text style={[styles.itemNumber, { color: colors.primary }]}>{invoice.invoice_number}</Text>
          </View>

          <View style={styles.clientRow}>
            <Icon name="building" size={14} color={colors.primary} />
            <Text style={[styles.clientName, { color: colors.text }]} numberOfLines={1}>{invoice.client_name}</Text>
          </View>

          <View style={styles.itemDetailsGrid}>
            <View style={styles.detailItem}>
              <Icon name="calendar" size={12} color={colors.textMuted} />
              <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Issued:</Text>
              <Text style={[styles.detailValue, { color: colors.text }]}>{formatDate(invoice.issue_date)}</Text>
            </View>
            <View style={styles.detailItem}>
              <Icon name="clock" size={12} color={colors.textMuted} />
              <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Due:</Text>
              <Text style={[styles.detailValue, isOverdue && { color: colors.error }, { color: colors.text }]}>
                {formatDate(invoice.due_date)}
              </Text>
            </View>
          </View>

          <View style={[styles.amountRow, { borderTopColor: colors.border }]}>
            <Text style={[styles.amountLabel, { color: colors.textMuted }]}>Total Amount</Text>
            <Text style={[styles.amount, { color: colors.text }]}>{formatCurrency(invoice.total)}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const QuotationItemComponent = ({ quotation }: { quotation: Quotation }) => {
    const status = getStatusColor(quotation.status);
    const daysUntilExpiry = getDaysUntilDue(quotation.valid_until);
    const isExpired = isQuotationExpired(quotation);

    return (
      <TouchableOpacity
        style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.border }]}
        activeOpacity={0.7}
        onPress={() => router.push({ pathname: '/quotation-detail', params: { id: quotation.id } })}
      >
        <View style={styles.itemCardHeader}>
          <View style={styles.itemHeaderLeft}>
            <View style={[styles.statusBadge, { backgroundColor: status.bg }]}>
              <Text style={[styles.statusText, { color: status.color }]}>
                {quotation.status.charAt(0).toUpperCase() + quotation.status.slice(1)}
              </Text>
            </View>
            {!isExpired && daysUntilExpiry <= 3 && (
              <View style={[styles.expiringBadge, { backgroundColor: `${colors.warning}20` }]}>
                <Icon name="hourglass" size={10} color={colors.warning} />
                <Text style={[styles.expiringText, { color: colors.warning }]}>
                  {daysUntilExpiry === 0 ? 'Expires today' : `${daysUntilExpiry}d left`}
                </Text>
              </View>
            )}
            {isExpired && (
              <View style={[styles.expiredBadge, { backgroundColor: `${colors.textMuted}20` }]}>
                <Icon name="hourglass-end" size={10} color={colors.textMuted} />
                <Text style={[styles.expiredText, { color: colors.textMuted }]}>Expired</Text>
              </View>
            )}
          </View>
          <TouchableOpacity 
            style={[styles.moreButton, { backgroundColor: `${colors.textMuted}20` }]}
            onPress={(e) => {
              e.stopPropagation();
              setSelectedItem({ type: 'quotation', data: quotation });
              setShowActionsModal(true);
            }}
          >
            <Icon name="ellipsis-vertical" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <View style={styles.itemCardBody}>
          <View style={styles.itemInfoRow}>
            <Icon name="hashtag" size={12} color={colors.textMuted} />
            <Text style={[styles.itemNumber, { color: colors.success }]}>{quotation.quotation_number}</Text>
          </View>

          <View style={styles.clientRow}>
            <Icon name="building" size={14} color={colors.success} />
            <Text style={[styles.clientName, { color: colors.text }]} numberOfLines={1}>{quotation.client_name}</Text>
          </View>

          <View style={styles.itemDetailsGrid}>
            <View style={styles.detailItem}>
              <Icon name="calendar" size={12} color={colors.textMuted} />
              <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Issued:</Text>
              <Text style={[styles.detailValue, { color: colors.text }]}>{formatDate(quotation.issue_date)}</Text>
            </View>
            <View style={styles.detailItem}>
              <Icon name="hourglass" size={12} color={colors.textMuted} />
              <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Valid until:</Text>
              <Text style={[styles.detailValue, isExpired && { color: colors.textMuted, textDecorationLine: 'line-through' }, { color: colors.text }]}>
                {formatDate(quotation.valid_until)}
              </Text>
            </View>
          </View>

          <View style={[styles.amountRow, { borderTopColor: colors.border }]}>
            <Text style={[styles.amountLabel, { color: colors.textMuted }]}>Total Amount</Text>
            <Text style={[styles.amount, { color: colors.text }]}>{formatCurrency(quotation.total)}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderSearchResultsComponent = () => {
    const hasResults = searchResults.invoices.length > 0 || searchResults.quotations.length > 0;
    
    return (
      <ScrollView 
        style={[styles.searchResultsScrollView, { backgroundColor: colors.background }]}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.searchResultsScrollContent}
      >
        {searchResults.invoices.length > 0 && (
          <View style={styles.sectionContainer}>
            <Text style={[styles.searchSectionTitle, { color: colors.text }]}>Invoices ({searchResults.invoices.length})</Text>
            {searchResults.invoices.map((invoice) => (
              <InvoiceItemComponent key={invoice.id} invoice={invoice} />
            ))}
          </View>
        )}
        
        {searchResults.quotations.length > 0 && (
          <View style={styles.sectionContainer}>
            <Text style={[styles.searchSectionTitle, { color: colors.text }]}>Quotations ({searchResults.quotations.length})</Text>
            {searchResults.quotations.map((quotation) => (
              <QuotationItemComponent key={quotation.id} quotation={quotation} />
            ))}
          </View>
        )}
        
        {!hasResults && (
          <View style={styles.emptySearchState}>
            <Icon name="search" size={50} color={colors.textMuted} />
            <Text style={[styles.emptySearchTitle, { color: colors.text }]}>No results found</Text>
            <Text style={[styles.emptySearchText, { color: colors.textMuted }]}>
              No invoices or quotations match "{searchQuery}"
            </Text>
          </View>
        )}
      </ScrollView>
    );
  };

  const renderRecentInvoices = () => (
    <View style={styles.sectionContainer}>
      <View style={[styles.sectionHeader, isSmallScreen && styles.sectionHeaderSmall]}>
        <Text style={[styles.sectionTitle, isSmallScreen && styles.sectionTitleSmall, { color: colors.text }]}>
          Recent Invoices
        </Text>
        <TouchableOpacity 
          style={[styles.viewAllButton, isSmallScreen && styles.viewAllButtonSmall]}
          onPress={() => router.push('/invoices')}
        >
          <Text style={[styles.viewAllText, { color: colors.primary }]}>View More</Text>
          <Icon name="arrow-right" size={14} color={colors.primary} style={{ marginLeft: 6 }} />
        </TouchableOpacity>
      </View>
      
      {loading ? (
        <>
          <ShimmerInvoiceCard />
          <ShimmerInvoiceCard />
          <ShimmerInvoiceCard />
          <ShimmerInvoiceCard />
          <ShimmerInvoiceCard />
        </>
      ) : recentInvoices.length > 0 ? (
        recentInvoices.map((invoice) => (
          <InvoiceItemComponent key={invoice.id} invoice={invoice} />
        ))
      ) : (
        <View style={[styles.emptyState, { backgroundColor: colors.cardSecondary, borderColor: colors.border }]}>
          <Icon name="file-invoice" size={50} color={colors.textMuted} />
          <Text style={[styles.emptyStateTitle, { color: colors.text }]}>No Invoices Yet</Text>
          <Text style={[styles.emptyStateText, { color: colors.textMuted }]}>Start by creating your first invoice</Text>
          <TouchableOpacity 
            style={[styles.emptyStateButton, { backgroundColor: colors.primary }]}
            onPress={() => router.push('/create-invoice')}
          >
            <Icon name="plus" size={16} color="#000000" />
            <Text style={styles.emptyStateButtonText}>Create Invoice</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  const renderRecentQuotations = () => (
    <View style={styles.sectionContainer}>
      <View style={[styles.sectionHeader, isSmallScreen && styles.sectionHeaderSmall]}>
        <Text style={[styles.sectionTitle, isSmallScreen && styles.sectionTitleSmall, { color: colors.text }]}>
          Recent Quotes
        </Text>
        <TouchableOpacity 
          style={[styles.viewAllButton, isSmallScreen && styles.viewAllButtonSmall]}
          onPress={() => router.push('/quotations')}
        >
          <Text style={[styles.viewAllText, { color: colors.success }]}>View More</Text>
          <Icon name="arrow-right" size={14} color={colors.success} style={{ marginLeft: 6 }} />
        </TouchableOpacity>
      </View>
      
      {loading ? (
        <>
          <ShimmerQuotationCard />
          <ShimmerQuotationCard />
          <ShimmerQuotationCard />
          <ShimmerQuotationCard />
          <ShimmerQuotationCard />
        </>
      ) : recentQuotations.length > 0 ? (
        recentQuotations.map((quotation) => (
          <QuotationItemComponent key={quotation.id} quotation={quotation} />
        ))
      ) : (
        <View style={[styles.emptyState, { backgroundColor: colors.cardSecondary, borderColor: colors.border }]}>
          <Icon name="quote-right" size={50} color={colors.textMuted} />
          <Text style={[styles.emptyStateTitle, { color: colors.text }]}>No Quotes Yet</Text>
          <Text style={[styles.emptyStateText, { color: colors.textMuted }]}>Start by creating your first quotation</Text>
          <TouchableOpacity 
            style={[styles.emptyStateButton, { backgroundColor: colors.success }]}
            onPress={() => router.push('/create-quotation')}
          >
            <Icon name="plus" size={16} color="#000000" />
            <Text style={styles.emptyStateButtonText}>Create Quote</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  const renderActionsModal = () => (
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
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {selectedItem ? `${selectedItem.type === 'invoice' ? 'Invoice' : 'Quotation'} Actions` : 'Actions'}
            </Text>
            <TouchableOpacity onPress={() => setShowActionsModal(false)}>
              <Icon name="xmark" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
          
          {selectedItem && (
            <View style={styles.modalInfo}>
              <Text style={[styles.modalItemNumber, { color: colors.primary }]}>
                {selectedItem.type === 'invoice' 
                  ? (selectedItem.data as Invoice).invoice_number
                  : (selectedItem.data as Quotation).quotation_number}
              </Text>
              <Text style={[styles.modalClient, { color: colors.text }]}>
                {(selectedItem.data as Invoice | Quotation).client_name}
              </Text>
              <Text style={[styles.modalAmount, { color: colors.text }]}>
                {formatCurrency((selectedItem.data as Invoice | Quotation).total)}
              </Text>
            </View>
          )}

          <View style={styles.modalActions}>
            <TouchableOpacity
              style={styles.modalActionButton}
              onPress={() => {
                setShowActionsModal(false);
                if (selectedItem && selectedItem.type === 'invoice') {
                  router.push({ pathname: '/invoice-detail', params: { id: selectedItem.data.id } });
                } else if (selectedItem && selectedItem.type === 'quotation') {
                  router.push({ pathname: '/quotation-detail', params: { id: selectedItem.data.id } });
                }
              }}
            >
              <View style={[styles.modalActionIcon, { backgroundColor: `${colors.primary}20` }]}>
                <Icon name="eye" size={18} color={colors.primary} />
              </View>
              <Text style={[styles.modalActionText, { color: colors.text }]}>View Details</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.modalActionButton}
              onPress={() => {
                if (selectedItem) {
                  handleShare(selectedItem.type, selectedItem.data);
                }
              }}
            >
              <View style={[styles.modalActionIcon, { backgroundColor: `${colors.primary}20` }]}>
                <Icon name="share" size={18} color={colors.primary} />
              </View>
              <Text style={[styles.modalActionText, { color: colors.text }]}>Share</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.modalActionButton}
              onPress={() => {
                setShowActionsModal(false);
                Alert.alert('Info', 'Edit feature coming soon!');
              }}
            >
              <View style={[styles.modalActionIcon, { backgroundColor: `${colors.primary}20` }]}>
                <Icon name="pen-to-square" size={18} color={colors.primary} />
              </View>
              <Text style={[styles.modalActionText, { color: colors.text }]}>Edit</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.modalActionButton}
              onPress={() => {
                setShowActionsModal(false);
                Alert.alert('Info', 'Download PDF feature coming soon!');
              }}
            >
              <View style={[styles.modalActionIcon, { backgroundColor: `${colors.primary}20` }]}>
                <Icon name="download" size={18} color={colors.primary} />
              </View>
              <Text style={[styles.modalActionText, { color: colors.text }]}>Download PDF</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.modalActionButton}
              onPress={() => {
                setShowActionsModal(false);
                Alert.alert('Info', 'Duplicate feature coming soon!');
              }}
            >
              <View style={[styles.modalActionIcon, { backgroundColor: `${colors.primary}20` }]}>
                <Icon name="copy" size={18} color={colors.primary} />
              </View>
              <Text style={[styles.modalActionText, { color: colors.text }]}>Duplicate</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={[styles.modalActionButton, styles.deleteActionButton]}
              onPress={() => {
                setShowActionsModal(false);
                if (selectedItem) {
                  openDeleteConfirmation(
                    selectedItem.type,
                    selectedItem.data.id,
                    selectedItem.type === 'invoice' 
                      ? (selectedItem.data as Invoice).invoice_number 
                      : (selectedItem.data as Quotation).quotation_number,
                    selectedItem.data.client_name
                  );
                }
              }}
            >
              <View style={[styles.modalActionIcon, { backgroundColor: `${colors.error}20` }]}>
                <Icon name="trash" size={18} color={colors.error} />
              </View>
              <Text style={[styles.modalActionText, { color: colors.error }]}>Delete</Text>
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      
      {renderNetworkAlert()}
      {renderHeader()}
      
      <View style={styles.mainContent}>
        {renderSearchBar()}
        
        {showSearchResults ? (
          renderSearchResultsComponent()
        ) : (
          <ScrollView 
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            }
          >
            {loading ? (
              <View style={styles.statsGrid}>
                <ShimmerStatsCard />
                <ShimmerStatsCard />
                <ShimmerStatsCard />
                <ShimmerStatsCard />
              </View>
            ) : (
              renderStats()
            )}
            
            {renderRecentInvoices()}
            {renderRecentQuotations()}
          </ScrollView>
        )}
      </View>
      
      <BottomNav />
      {renderActionsModal()}
      <DeleteModal />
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
  
  // Delete Modal Styles
  deleteModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  deleteModalContent: {
    borderRadius: 20,
    width: '100%',
    maxWidth: 400,
    borderWidth: 1,
    overflow: 'hidden',
  },
  deleteModalHeader: {
    alignItems: 'center',
    padding: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#24262B',
  },
  deleteModalIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  deleteModalTitle: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  deleteModalSubtitle: {
    fontSize: 14,
    textAlign: 'center',
  },
  deleteModalInfo: {
    padding: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#24262B',
  },
  deleteModalItemInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  deleteModalItemIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  deleteModalItemDetails: {
    flex: 1,
  },
  deleteModalItemNumber: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  deleteModalClient: {
    fontSize: 14,
  },
  deleteModalWarning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 8,
    padding: 12,
    gap: 8,
  },
  deleteModalWarningText: {
    fontSize: 13,
    lineHeight: 18,
    flex: 1,
  },
  deleteModalActions: {
    flexDirection: 'row',
    padding: 20,
    gap: 12,
  },
  deleteModalButton: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteModalCancelButton: {
    borderWidth: 1,
  },
  deleteModalDeleteButton: {
    flexDirection: 'row',
  },
  deleteModalCancelText: {
    fontSize: 16,
    fontWeight: '600',
  },
  deleteModalDeleteText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  
  logoImage: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginLeft: 8,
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
  logo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoText: {
    fontSize: 22,
    fontWeight: '700',
  },
  logoTextSmall: {
    fontSize: 20,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 12,
  },
  headerActionsSmall: {
    gap: 10,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconButtonSmall: {
    width: 32,
    height: 32,
  },
  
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
  
  mainContent: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 120,
  },
  
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 30,
    paddingHorizontal: 10,
    justifyContent: 'space-between',
  },
  statCardWrapper: {
    width: '48%',
    marginBottom: 12,
  },
  statCard: {
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
  },
  statIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statInfo: {
    flex: 1,
  },
  statNumber: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 4,
  },
  statNumberSmall: {
    fontSize: 18,
  },
  statLabel: {
    fontSize: 13,
  },
  statLabelSmall: {
    fontSize: 12,
  },
  
  sectionContainer: {
    marginBottom: 30,
    paddingHorizontal: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionHeaderSmall: {
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
  },
  sectionTitleSmall: {
    fontSize: 18,
  },
  viewAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  viewAllButtonSmall: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  viewAllText: {
    fontSize: 14,
    fontWeight: '500',
  },
  
  // Item Cards
  itemCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
  },
  itemCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  itemHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  expiringBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  expiringText: {
    fontSize: 11,
    fontWeight: '500',
  },
  expiredBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  expiredText: {
    fontSize: 11,
    fontWeight: '500',
  },
  overdueBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  overdueText: {
    fontSize: 11,
    fontWeight: '500',
  },
  moreButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemCardBody: {
    gap: 12,
  },
  itemInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  itemNumber: {
    fontSize: 16,
    fontWeight: '600',
  },
  clientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  clientName: {
    fontSize: 15,
    fontWeight: '500',
    flex: 1,
  },
  itemDetailsGrid: {
    flexDirection: 'row',
    gap: 16,
  },
  detailItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailLabel: {
    fontSize: 12,
  },
  detailValue: {
    fontSize: 12,
    fontWeight: '500',
  },
  amountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
  },
  amountLabel: {
    fontSize: 14,
  },
  amount: {
    fontSize: 20,
    fontWeight: '700',
  },
  
  emptyState: {
    borderRadius: 14,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginTop: 20,
    marginBottom: 8,
  },
  emptyStateText: {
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
  
  searchResultsScrollView: {
    flex: 1,
  },
  searchResultsScrollContent: {
    paddingBottom: 100,
  },
  searchSectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  emptySearchState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 100,
  },
  emptySearchTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginTop: 20,
    marginBottom: 8,
  },
  emptySearchText: {
    fontSize: 14,
    textAlign: 'center',
  },
  
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    borderRadius: 16,
    width: '85%',
    maxWidth: 400,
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
    gap: 8,
  },
  modalItemNumber: {
    fontSize: 18,
    fontWeight: '700',
  },
  modalClient: {
    fontSize: 14,
  },
  modalAmount: {
    fontSize: 16,
    fontWeight: '600',
  },
  modalActions: {
    padding: 16,
  },
  modalActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(36, 38, 43, 0.5)',
  },
  modalActionIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteActionButton: {
    borderBottomWidth: 0,
    marginTop: 4,
  },
  modalActionText: {
    fontSize: 15,
    fontWeight: '500',
    flex: 1,
  },
});