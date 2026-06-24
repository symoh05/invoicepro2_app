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
  TextInput,
  Modal,
  FlatList,
  Animated,
} from 'react-native';
import { useRouter } from 'expo-router';
import Icon from 'react-native-vector-icons/FontAwesome6';
import BottomNav from './components/BottomNav';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from './contexts/ThemeContext';

// Supabase configuration
const SUPABASE_URL = 'https://balpwwwsmekiwtznuqnd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_MXWTSjd8S8no2SgVip5RPw_DNhJsk6e';

interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  price: number;
  total: number;
}

interface Invoice {
  id: string;
  invoice_number: string;
  client_name: string;
  client_email: string;
  client_phone: string;
  client_company: string;
  client_address: string;
  issue_date: string;
  due_date: string;
  items: InvoiceItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  notes: string;
  terms: string[];
  status: string;
  payment_method?: string;
  paid_amount?: number;
  paid_date?: string;
  created_at: string;
  updated_at: string;
}

export default function InvoicesScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const { colors, isDark } = useTheme();
  
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState('newest');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const fadeAnim = useState(new Animated.Value(0))[0];

  // Network state
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);
  const [networkAlertType, setNetworkAlertType] = useState<'error' | 'success'>('error');
  const networkAlertAnim = useRef(new Animated.Value(0)).current;

  // Shimmer Components - Dynamic with theme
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

  const ShimmerStatsCard = () => (
    <View style={styles.statItem}>
      <ShimmerLine width={60} height={28} borderRadius={4} style={{ marginBottom: 6 }} />
      <ShimmerLine width={50} height={12} borderRadius={4} />
    </View>
  );

  const ShimmerInvoiceCard = () => (
    <View style={[styles.invoiceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.invoiceCardHeader}>
        <View style={styles.invoiceHeaderLeft}>
          <ShimmerLine width={80} height={24} borderRadius={12} />
          <ShimmerLine width={100} height={20} borderRadius={8} />
        </View>
        <ShimmerLine width={32} height={32} borderRadius={8} />
      </View>
      <View style={styles.invoiceCardBody}>
        <View style={styles.invoiceInfoRow}>
          <ShimmerLine width={16} height={12} borderRadius={4} />
          <ShimmerLine width={120} height={16} borderRadius={4} />
        </View>
        <View style={styles.clientRow}>
          <ShimmerLine width={14} height={14} borderRadius={4} />
          <ShimmerLine width={150} height={20} borderRadius={4} />
        </View>
        <View style={styles.invoiceDetailsGrid}>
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

  const statusOptions = [
    { label: 'All', value: null },
    { label: 'Paid', value: 'paid' },
    { label: 'Pending', value: 'pending' },
    { label: 'Overdue', value: 'overdue' },
    { label: 'Draft', value: 'draft' },
    { label: 'Cancelled', value: 'cancelled' },
  ];

  const sortOptions = [
    { label: 'Newest First', value: 'newest' },
    { label: 'Oldest First', value: 'oldest' },
    { label: 'Amount: High to Low', value: 'amount-high' },
    { label: 'Amount: Low to High', value: 'amount-low' },
    { label: 'Due Date', value: 'due-date' },
  ];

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
            fetchInvoices();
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

  const fetchInvoices = async () => {
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/invoices?select=*&order=created_at.desc`, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      setInvoices(data);
    } catch (error) {
      console.error('Error fetching invoices:', error);
      if (!isConnected) {
        showNetworkMessage('error');
      } else {
        Alert.alert('Error', 'Failed to load invoices. Please check your connection.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const refreshData = async () => {
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      setRefreshing(false);
      return;
    }
    
    await fetchInvoices();
  };

  const deleteInvoice = async (id: string) => {
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      return;
    }

    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/invoices?id=eq.${id}`, {
        method: 'DELETE',
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        setInvoices(prev => prev.filter(q => q.id !== id));
        Alert.alert('Success', 'Invoice deleted successfully');
      } else {
        throw new Error('Failed to delete invoice');
      }
    } catch (error) {
      console.error('Delete error:', error);
      Alert.alert('Error', 'Failed to delete invoice');
    }
  };

  useEffect(() => {
    fetchInvoices();
  }, []);

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshData();
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'paid':
        return { color: colors.success, bg: `${colors.success}20`, text: 'Paid' };
      case 'pending':
        return { color: colors.warning, bg: `${colors.warning}20`, text: 'Pending' };
      case 'overdue':
        return { color: colors.error, bg: `${colors.error}20`, text: 'Overdue' };
      case 'draft':
        return { color: colors.textMuted, bg: `${colors.textMuted}20`, text: 'Draft' };
      case 'cancelled':
        return { color: colors.textMuted, bg: `${colors.textMuted}20`, text: 'Cancelled' };
      default:
        return { color: colors.textMuted, bg: `${colors.textMuted}20`, text: 'Unknown' };
    }
  };

  const formatCurrency = (amount: number) => {
    return `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2 })}`;
  };

  const formatDate = (date: string | Date) => {
    return new Date(date).toLocaleDateString('en-KE', {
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

  const filterAndSortInvoices = () => {
    let filtered = [...invoices];

    if (searchQuery) {
      filtered = filtered.filter(invoice =>
        invoice.invoice_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
        invoice.client_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (invoice.client_email && invoice.client_email.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (invoice.client_company && invoice.client_company.toLowerCase().includes(searchQuery.toLowerCase()))
      );
    }

    if (statusFilter) {
      filtered = filtered.filter(invoice => {
        if (statusFilter === 'overdue') {
          return isInvoiceOverdue(invoice) && invoice.status !== 'paid';
        }
        return invoice.status.toLowerCase() === statusFilter.toLowerCase();
      });
    }

    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'newest':
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        case 'oldest':
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        case 'amount-high':
          return b.total - a.total;
        case 'amount-low':
          return a.total - b.total;
        case 'due-date':
          return new Date(a.due_date).getTime() - new Date(b.due_date).getTime();
        default:
          return 0;
      }
    });

    return filtered;
  };

  const filteredInvoices = filterAndSortInvoices();

  const handleDeleteInvoice = (id: string, invoiceNumber: string) => {
    Alert.alert(
      'Delete Invoice',
      `Are you sure you want to delete invoice ${invoiceNumber}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: () => {
            deleteInvoice(id);
            setShowActionsModal(false);
          }
        }
      ]
    );
  };

  const handleInvoiceAction = (action: string, invoice: Invoice) => {
    setShowActionsModal(false);
    
    switch (action) {
      case 'view':
        router.push({ pathname: '/invoice-detail', params: { id: invoice.id } });
        break;
      case 'edit':
        Alert.alert('Info', 'Edit feature coming soon');
        break;
      case 'download':
        Alert.alert('Info', 'PDF download feature coming soon');
        break;
      case 'share':
        Alert.alert('Info', 'Share feature coming soon');
        break;
      case 'duplicate':
        Alert.alert('Info', 'Duplicate feature coming soon');
        break;
      case 'delete':
        handleDeleteInvoice(invoice.id, invoice.invoice_number);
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
          <Text style={[styles.headerTitle, isSmallScreen && styles.headerTitleSmall, { color: colors.text }]}>Invoices</Text>
          {!isConnected && (
            <View style={[styles.offlineBadge, { backgroundColor: `${colors.error}20` }]}>
              <Icon name="wifi-slash" size={10} color={colors.error} />
              <Text style={[styles.offlineBadgeText, { color: colors.error }]}>Offline</Text>
            </View>
          )}
        </View>
        <TouchableOpacity 
          style={[styles.newInvoiceButton, { backgroundColor: colors.primary }]}
          onPress={() => {
            if (!isConnected) {
              Alert.alert('Offline', 'You need an internet connection to create a new invoice.');
              return;
            }
            router.push('/create-invoice');
          }}
          disabled={!isConnected}
        >
          <Icon name="plus" size={16} color="#000000" />
          <Text style={[styles.newInvoiceText, { color: "#000000" }]}>
            New Invoice
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderSearchBar = () => (
    <View style={[styles.searchContainer, isSmallScreen && styles.searchContainerSmall, { backgroundColor: colors.background }]}>
      <View style={[styles.searchInputContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
        <Icon name="search" size={16} color={colors.textMuted} style={styles.searchIcon} />
        <TextInput
          style={[styles.searchInput, isSmallScreen && styles.searchInputSmall, { color: colors.text }]}
          placeholder="Search invoices..."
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
      <TouchableOpacity 
        style={[styles.filterButton, isSmallScreen && styles.filterButtonSmall, { borderColor: colors.primary }]}
        onPress={() => setShowFilters(!showFilters)}
      >
        <Icon name="sliders" size={16} color={colors.primary} />
        <Text style={[styles.filterButtonText, isSmallScreen && styles.filterButtonTextSmall, { color: colors.primary }]}>
          Filters
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderFilters = () => {
    if (!showFilters) return null;

    return (
      <Animated.View style={[styles.filtersContainer, { backgroundColor: colors.card, borderColor: colors.border, opacity: fadeAnim }]}>
        <View style={styles.filterSection}>
          <Text style={[styles.filterSectionTitle, { color: colors.textMuted }]}>Status</Text>
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.statusFiltersContainer}
          >
            {statusOptions.map((status, index) => (
              <TouchableOpacity
                key={index}
                style={[
                  styles.statusFilterButton,
                  { borderColor: colors.border, backgroundColor: colors.cardSecondary },
                  statusFilter === status.value && [styles.statusFilterButtonActive, { borderColor: colors.primary, backgroundColor: `${colors.primary}20` }]
                ]}
                onPress={() => setStatusFilter(status.value)}
              >
                <Text style={[
                  styles.statusFilterText,
                  { color: colors.textMuted },
                  statusFilter === status.value && [styles.statusFilterTextActive, { color: colors.primary }]
                ]}>
                  {status.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <View style={styles.filterSection}>
          <Text style={[styles.filterSectionTitle, { color: colors.textMuted }]}>Sort By</Text>
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sortOptionsContainer}
          >
            {sortOptions.map((option, index) => (
              <TouchableOpacity
                key={index}
                style={[
                  styles.sortOptionButton,
                  { borderColor: colors.border, backgroundColor: colors.cardSecondary },
                  sortBy === option.value && [styles.sortOptionButtonActive, { borderColor: colors.primary, backgroundColor: `${colors.primary}20` }]
                ]}
                onPress={() => setSortBy(option.value)}
              >
                <Text style={[
                  styles.sortOptionText,
                  { color: colors.textMuted },
                  sortBy === option.value && [styles.sortOptionTextActive, { color: colors.primary }]
                ]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <View style={styles.filterActions}>
          <TouchableOpacity 
            style={styles.clearFiltersButton}
            onPress={() => {
              setStatusFilter(null);
              setSortBy('newest');
              setSearchQuery('');
            }}
          >
            <Text style={[styles.clearFiltersText, { color: colors.primary }]}>Clear All Filters</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    );
  };

  const renderInvoiceCard = ({ item }: { item: Invoice }) => {
    const status = getStatusColor(item.status);
    const daysUntilDue = getDaysUntilDue(item.due_date);
    const isOverdue = isInvoiceOverdue(item);
    const actualStatus = isOverdue ? 'overdue' : item.status;
    const statusColor = getStatusColor(actualStatus);

    return (
      <TouchableOpacity
        style={[styles.invoiceCard, { backgroundColor: colors.card, borderColor: colors.border }]}
        activeOpacity={0.7}
        onPress={() => router.push({ pathname: '/invoice-detail', params: { id: item.id } })}
        onLongPress={() => {
          setSelectedInvoice(item);
          setShowActionsModal(true);
        }}
      >
        <View style={styles.invoiceCardHeader}>
          <View style={styles.invoiceHeaderLeft}>
            <View style={[styles.statusBadge, { backgroundColor: statusColor.bg }]}>
              <Text style={[styles.statusText, { color: statusColor.color }]}>
                {statusColor.text}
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
            style={[styles.moreButton, { backgroundColor: colors.cardSecondary }]}
            onPress={(e) => {
              e.stopPropagation();
              setSelectedInvoice(item);
              setShowActionsModal(true);
            }}
          >
            <Icon name="ellipsis-vertical" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <View style={styles.invoiceCardBody}>
          <View style={styles.invoiceInfoRow}>
            <Icon name="hashtag" size={12} color={colors.textMuted} />
            <Text style={[styles.invoiceNumber, { color: colors.primary }]}>{item.invoice_number}</Text>
          </View>

          <View style={styles.clientRow}>
            <Icon name="building" size={14} color={colors.primary} />
            <Text style={[styles.clientName, { color: colors.text }]} numberOfLines={1}>{item.client_name}</Text>
          </View>

          <View style={styles.invoiceDetailsGrid}>
            <View style={styles.detailItem}>
              <Icon name="calendar" size={12} color={colors.textMuted} />
              <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Issued:</Text>
              <Text style={[styles.detailValue, { color: colors.text }]}>{formatDate(item.issue_date)}</Text>
            </View>
            <View style={styles.detailItem}>
              <Icon name="clock" size={12} color={colors.textMuted} />
              <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Due:</Text>
              <Text style={[styles.detailValue, isOverdue && { color: colors.error }, { color: colors.text }]}>
                {formatDate(item.due_date)}
              </Text>
            </View>
          </View>

          <View style={[styles.amountRow, { borderTopColor: colors.border }]}>
            <Text style={[styles.amountLabel, { color: colors.textMuted }]}>Total Amount</Text>
            <Text style={[styles.amount, { color: colors.text }]}>{formatCurrency(item.total)}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderStats = () => {
    const stats = {
      total: invoices.length,
      paid: invoices.filter(i => i.status === 'paid').length,
      pending: invoices.filter(i => i.status === 'pending').length,
      overdue: invoices.filter(i => isInvoiceOverdue(i)).length,
      totalAmount: invoices.reduce((sum, invoice) => sum + invoice.total, 0),
      paidAmount: invoices.filter(i => i.status === 'paid').reduce((sum, invoice) => sum + invoice.total, 0),
    };

    if (loading) {
      return (
        <View style={[styles.statsContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.statsGrid}>
            <ShimmerStatsCard />
            <ShimmerStatsCard />
            <ShimmerStatsCard />
            <ShimmerStatsCard />
          </View>
          <View style={[styles.totalAmountContainer, { borderTopColor: colors.border }]}>
            <ShimmerLine width={80} height={12} borderRadius={4} style={{ marginBottom: 4 }} />
            <ShimmerLine width={150} height={28} borderRadius={4} />
          </View>
        </View>
      );
    }

    return (
      <View style={[styles.statsContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.statsGrid}>
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: colors.text }]}>{stats.total}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Total</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: colors.success }]}>{stats.paid}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Paid</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: colors.warning }]}>{stats.pending}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Pending</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: colors.error }]}>{stats.overdue}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Overdue</Text>
          </View>
        </View>
        <View style={[styles.totalAmountContainer, { borderTopColor: colors.border }]}>
          <Text style={[styles.totalAmountLabel, { color: colors.textMuted }]}>Total Value</Text>
          <Text style={[styles.totalAmount, { color: colors.primary }]}>{formatCurrency(stats.totalAmount)}</Text>
        </View>
      </View>
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Icon name="file-invoice" size={60} color={colors.textMuted} />
      <Text style={[styles.emptyStateTitle, { color: colors.text }]}>No invoices found</Text>
      <Text style={[styles.emptyStateSubtitle, { color: colors.textMuted }]}>
        {searchQuery || statusFilter ? 'Try changing your search or filter criteria' : 
         !isConnected ? 'Check your internet connection' :
         'Create your first invoice to get started'}
      </Text>
      {!searchQuery && !statusFilter && isConnected && (
        <TouchableOpacity 
          style={[styles.emptyStateButton, { backgroundColor: colors.primary }]}
          onPress={() => router.push('/create-invoice')}
        >
          <Icon name="plus" size={16} color="#000000" />
          <Text style={styles.emptyStateButtonText}>Create Invoice</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      
      {renderNetworkAlert()}
      {renderHeader()}
      
      <View style={styles.mainContent}>
        {renderSearchBar()}
        {renderFilters()}
        
        <ScrollView 
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
              enabled={isConnected}
            />
          }
        >
          {renderStats()}
          
          <View style={styles.resultsHeader}>
            <Text style={[styles.resultsTitle, { color: colors.text }]}>
              {filteredInvoices.length} {filteredInvoices.length === 1 ? 'Invoice' : 'Invoices'}
            </Text>
            {filteredInvoices.length > 0 && (
              <Text style={[styles.resultsSubtitle, { color: colors.textMuted }]}>
                {statusFilter ? `Filtered by: ${statusFilter}` : 'All invoices'}
              </Text>
            )}
          </View>

          {loading ? (
            <View style={styles.invoicesList}>
              <ShimmerInvoiceCard />
              <ShimmerInvoiceCard />
              <ShimmerInvoiceCard />
            </View>
          ) : filteredInvoices.length > 0 ? (
            <FlatList
              data={filteredInvoices}
              renderItem={renderInvoiceCard}
              keyExtractor={(item) => item.id}
              scrollEnabled={false}
              contentContainerStyle={styles.invoicesList}
              showsVerticalScrollIndicator={false}
            />
          ) : (
            renderEmptyState()
          )}
        </ScrollView>
      </View>

      <BottomNav />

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
              <Text style={[styles.modalTitle, { color: colors.text }]}>Invoice Actions</Text>
              <TouchableOpacity onPress={() => setShowActionsModal(false)}>
                <Icon name="times" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            
            {selectedInvoice && (
              <View style={[styles.modalInvoiceInfo, { borderBottomColor: colors.border }]}>
                <Text style={[styles.modalInvoiceNumber, { color: colors.primary }]}>{selectedInvoice.invoice_number}</Text>
                <Text style={[styles.modalInvoiceClient, { color: colors.text }]}>{selectedInvoice.client_name}</Text>
                <Text style={[styles.modalInvoiceAmount, { color: colors.text }]}>{formatCurrency(selectedInvoice.total)}</Text>
                <View style={[styles.modalStatusBadge, { 
                  backgroundColor: isInvoiceOverdue(selectedInvoice) ? 
                    `${colors.error}20` : 
                    `${colors.success}20`
                }]}>
                  <Text style={[styles.modalStatusText, { 
                    color: isInvoiceOverdue(selectedInvoice) ? 
                      colors.error : 
                      colors.success
                  }]}>
                    {isInvoiceOverdue(selectedInvoice) ? 'Overdue' : selectedInvoice.status.charAt(0).toUpperCase() + selectedInvoice.status.slice(1)}
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.modalActions}>
              {['view', 'edit', 'download', 'share', 'duplicate'].map((action) => (
                <TouchableOpacity
                  key={action}
                  style={[styles.modalActionButton, { borderBottomColor: `${colors.textMuted}20` }]}
                  onPress={() => handleInvoiceAction(action, selectedInvoice!)}
                >
                  <Icon 
                    name={
                      action === 'view' ? 'eye' :
                      action === 'edit' ? 'pen-to-square' :
                      action === 'download' ? 'download' :
                      action === 'share' ? 'share' :
                      'copy'
                    } 
                    size={18} 
                    color={colors.primary} 
                  />
                  <Text style={[styles.modalActionText, { color: colors.text }]}>
                    {action.charAt(0).toUpperCase() + action.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
              
              <TouchableOpacity
                style={[styles.modalActionButton, styles.deleteActionButton]}
                onPress={() => handleInvoiceAction('delete', selectedInvoice!)}
              >
                <Icon name="trash" size={18} color={colors.error} />
                <Text style={[styles.modalActionText, { color: colors.error }]}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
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
  newInvoiceButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  newInvoiceText: {
    fontSize: 14,
    fontWeight: '600',
  },
  searchContainer: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  searchContainerSmall: {
    paddingHorizontal: 15,
    paddingVertical: 12,
  },
  searchInputContainer: {
    flex: 1,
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
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  filterButtonSmall: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  filterButtonText: {
    fontSize: 14,
    fontWeight: '500',
  },
  filterButtonTextSmall: {
    fontSize: 13,
  },
  filtersContainer: {
    marginHorizontal: 20,
    marginBottom: 16,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
  },
  filterSection: {
    marginBottom: 16,
  },
  filterSectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  statusFiltersContainer: {
    gap: 8,
    paddingRight: 16,
  },
  statusFilterButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  statusFilterButtonActive: {
    borderWidth: 2,
  },
  statusFilterText: {
    fontSize: 13,
    fontWeight: '500',
  },
  statusFilterTextActive: {
    fontWeight: '600',
  },
  sortOptionsContainer: {
    gap: 8,
    paddingRight: 16,
  },
  sortOptionButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  sortOptionButtonActive: {
    borderWidth: 2,
  },
  sortOptionText: {
    fontSize: 13,
    fontWeight: '500',
  },
  sortOptionTextActive: {
    fontWeight: '600',
  },
  filterActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingTop: 8,
  },
  clearFiltersButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  clearFiltersText: {
    fontSize: 14,
    fontWeight: '500',
  },
  mainContent: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 120,
  },
  statsContainer: {
    marginHorizontal: 20,
    marginBottom: 20,
    borderRadius: 12,
    padding: 20,
    borderWidth: 1,
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
  },
  totalAmountContainer: {
    paddingTop: 16,
    borderTopWidth: 1,
    alignItems: 'center',
  },
  totalAmountLabel: {
    fontSize: 12,
    marginBottom: 4,
  },
  totalAmount: {
    fontSize: 28,
    fontWeight: '700',
  },
  resultsHeader: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  resultsTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 4,
  },
  resultsSubtitle: {
    fontSize: 13,
  },
  invoicesList: {
    gap: 12,
    paddingHorizontal: 20,
  },
  invoiceCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
  },
  invoiceCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  invoiceHeaderLeft: {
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
  invoiceCardBody: {
    gap: 12,
  },
  invoiceInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  invoiceNumber: {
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
  invoiceDetailsGrid: {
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
    alignItems: 'center',
    padding: 40,
    marginHorizontal: 20,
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
  },
  emptyStateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 8,
  },
  emptyStateButtonText: {
    color: '#000000',
    fontSize: 14,
    fontWeight: '600',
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
  modalInvoiceInfo: {
    padding: 20,
    alignItems: 'center',
    borderBottomWidth: 1,
    gap: 8,
  },
  modalInvoiceNumber: {
    fontSize: 18,
    fontWeight: '700',
  },
  modalInvoiceClient: {
    fontSize: 14,
  },
  modalInvoiceAmount: {
    fontSize: 16,
    fontWeight: '600',
  },
  modalStatusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    marginTop: 4,
  },
  modalStatusText: {
    fontSize: 12,
    fontWeight: '600',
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
  deleteActionButton: {
    borderBottomWidth: 0,
  },
  modalActionText: {
    fontSize: 16,
  },
});