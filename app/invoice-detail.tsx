import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Alert,
  Share,
  Modal,
  TextInput,
  Linking,
  Animated,
  RefreshControl,
  Dimensions,
  Platform,
} from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/FontAwesome6';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useTheme } from './contexts/ThemeContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';

const { width, height } = Dimensions.get('window');
const SUPABASE_URL = 'https://balpwwwsmekiwtznuqnd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_MXWTSjd8S8no2SgVip5RPw_DNhJsk6e';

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

// Global cache references
let cachedInvoice: Invoice | null = null;
let cachedInvoiceId: string | null = null;
let globalInvoicesCache: Invoice[] = [];
let isGlobalCacheLoaded = false;

type InvoiceItem = {
  id?: string;
  name: string;
  quantity: number;
  unit_price: number;
  total: number;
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
  items: InvoiceItem[];
  subtotal: number;
  discount: number;
  total: number;
  notes?: string;
  status: 'draft' | 'pending' | 'paid' | 'overdue';
  created_at: string;
  updated_at: string;
  quotation_id?: string;
};

// Shimmer Components (keep as is)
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

const ShimmerBlock = ({ width, height, isDark, style }: { width: number | string; height: number; isDark: boolean; style?: any }) => {
  return <ShimmerWave width={width} height={height} isDark={isDark} style={style} />;
};

const ShimmerStatusBadge = ({ isDark }: { isDark: boolean }) => (
  <View style={[styles.statusBadge, { backgroundColor: isDark ? '#1a1c21' : '#E5E5E5', borderColor: 'transparent', marginHorizontal: 16, marginTop: 16, marginBottom: 12, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 7, alignSelf: 'flex-start' }]}>
    <ShimmerBlock width={12} height={12} isDark={isDark} />
    <ShimmerBlock width={60} height={10} isDark={isDark} />
  </View>
);

const ShimmerInvoiceInfoCard = ({ isDark }: { isDark: boolean }) => (
  <View style={[styles.card, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5', marginHorizontal: 16, marginBottom: 12, padding: 12, borderRadius: 7, borderWidth: 1 }]}>
    <View style={styles.cardRow}>
      <View style={styles.cardColumn}>
        <ShimmerBlock width={60} height={9} isDark={isDark} />
        <ShimmerBlock width={80} height={16} isDark={isDark} style={{ marginTop: 4 }} />
      </View>
      <View style={styles.cardColumn}>
        <ShimmerBlock width={40} height={9} isDark={isDark} />
        <ShimmerBlock width={70} height={16} isDark={isDark} style={{ marginTop: 4 }} />
      </View>
      <View style={styles.cardColumn}>
        <ShimmerBlock width={50} height={9} isDark={isDark} />
        <ShimmerBlock width={80} height={16} isDark={isDark} style={{ marginTop: 4 }} />
      </View>
    </View>
  </View>
);

const ShimmerTotalAmountCard = ({ isDark }: { isDark: boolean }) => (
  <View style={[styles.totalCard, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5', marginHorizontal: 16, marginBottom: 12, padding: 16, borderRadius: 7, borderWidth: 1 }]}>
    <ShimmerBlock width={80} height={14} isDark={isDark} />
    <ShimmerBlock width={120} height={24} isDark={isDark} style={{ marginTop: 4 }} />
  </View>
);

const ShimmerClientCard = ({ isDark }: { isDark: boolean }) => (
  <View style={[styles.card, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5', marginHorizontal: 16, marginBottom: 12, padding: 12, borderRadius: 7, borderWidth: 1 }]}>
    <View style={styles.cardHeader}>
      <ShimmerBlock width={14} height={14} isDark={isDark} />
      <ShimmerBlock width={100} height={12} isDark={isDark} />
    </View>
    <View style={styles.infoRow}>
      <ShimmerBlock width={12} height={12} isDark={isDark} style={{ marginRight: 6 }} />
      <ShimmerBlock width={45} height={11} isDark={isDark} style={{ marginRight: 4 }} />
      <ShimmerBlock width={120} height={11} isDark={isDark} />
    </View>
    <View style={[styles.infoRow, { marginTop: 8 }]}>
      <ShimmerBlock width={12} height={12} isDark={isDark} style={{ marginRight: 6 }} />
      <ShimmerBlock width={45} height={11} isDark={isDark} style={{ marginRight: 4 }} />
      <ShimmerBlock width={150} height={11} isDark={isDark} />
    </View>
    <View style={[styles.infoRow, { marginTop: 8 }]}>
      <ShimmerBlock width={12} height={12} isDark={isDark} style={{ marginRight: 6 }} />
      <ShimmerBlock width={50} height={11} isDark={isDark} style={{ marginRight: 4 }} />
      <ShimmerBlock width={130} height={11} isDark={isDark} />
    </View>
  </View>
);

const ShimmerItemsCard = ({ isDark }: { isDark: boolean }) => (
  <View style={[styles.card, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5', marginHorizontal: 16, marginBottom: 12, padding: 12, borderRadius: 7, borderWidth: 1, overflow: 'hidden' }]}>
    <View style={styles.cardHeader}>
      <ShimmerBlock width={14} height={14} isDark={isDark} />
      <ShimmerBlock width={80} height={12} isDark={isDark} />
      <ShimmerBlock width={50} height={9} isDark={isDark} />
    </View>
    
    <View style={[styles.tableHeader, { marginBottom: 8 }]}>
      <ShimmerBlock width={120} height={9} isDark={isDark} />
      <ShimmerBlock width={40} height={9} isDark={isDark} />
      <ShimmerBlock width={60} height={9} isDark={isDark} />
      <ShimmerBlock width={70} height={9} isDark={isDark} />
    </View>
    
    {[1, 2, 3].map((i) => (
      <View key={i} style={[styles.itemRow, { borderBottomWidth: 0, marginBottom: 12, overflow: 'hidden' }]}>
        <View style={[styles.colItem, { overflow: 'hidden' }]}>
          <ShimmerBlock width={150} height={12} isDark={isDark} />
        </View>
        <View style={[styles.colQty, { alignItems: 'center' }]}>
          <ShimmerBlock width={30} height={12} isDark={isDark} />
        </View>
        <View style={[styles.colPrice, { alignItems: 'flex-end' }]}>
          <ShimmerBlock width={70} height={12} isDark={isDark} />
        </View>
        <View style={[styles.colTotal, { alignItems: 'flex-end' }]}>
          <ShimmerBlock width={80} height={12} isDark={isDark} />
        </View>
      </View>
    ))}
    
    <View style={[styles.totalsContainer, { marginTop: 12, paddingTop: 12 }]}>
      <View style={styles.totalRow}>
        <ShimmerBlock width={60} height={11} isDark={isDark} />
        <ShimmerBlock width={80} height={11} isDark={isDark} />
      </View>
      <View style={[styles.totalRow, { marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: isDark ? '#333333' : '#E5E5E5' }]}>
        <ShimmerBlock width={80} height={13} isDark={isDark} />
        <ShimmerBlock width={100} height={16} isDark={isDark} />
      </View>
    </View>
  </View>
);

const ShimmerNotesCard = ({ isDark }: { isDark: boolean }) => (
  <View style={[styles.card, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5', marginHorizontal: 16, marginBottom: 12, padding: 12, borderRadius: 7, borderWidth: 1 }]}>
    <View style={styles.cardHeader}>
      <ShimmerBlock width={14} height={14} isDark={isDark} />
      <ShimmerBlock width={60} height={12} isDark={isDark} />
    </View>
    <ShimmerBlock width="100%" height={40} isDark={isDark} />
  </View>
);

export default function InvoiceDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMenuModal, setShowMenuModal] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showUpdateSuccessModal, setShowUpdateSuccessModal] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [deleting, setDeleting] = useState(false);
  
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // Find invoice in global cache
  const findInvoiceInGlobalCache = () => {
    if (cachedInvoiceId === id && cachedInvoice) {
      setInvoice(cachedInvoice);
      setLoading(false);
      return true;
    }
    
    if (globalInvoicesCache.length > 0) {
      const found = globalInvoicesCache.find(inv => inv.id === id);
      if (found) {
        setInvoice(found);
        cachedInvoice = found;
        cachedInvoiceId = id;
        setLoading(false);
        return true;
      }
    }
    
    return false;
  };

  // Load from AsyncStorage cache
  const loadFromAsyncStorage = async () => {
    try {
      const cacheKey = `@cache:invoice:${id}`;
      const cached = await AsyncStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        setInvoice(parsed);
        cachedInvoice = parsed;
        cachedInvoiceId = id;
        setLoading(false);
        console.log('✅ Loaded invoice from AsyncStorage');
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error loading from AsyncStorage:', error);
      return false;
    }
  };

  // Fetch from Supabase
  const fetchFromSupabase = async () => {
    try {
      const networkState = await NetInfo.fetch();
      if (!networkState.isConnected) {
        console.log('📡 Offline - cannot fetch from Supabase');
        return false;
      }
      
      console.log('🌐 Fetching invoice from Supabase...');
      
      const response = await fetch(
        `${SUPABASE_URL}/rest/v1/invoices?id=eq.${id}&select=*`,
        {
          headers: {
            'apikey': SUPABASE_KEY,
            'Authorization': `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (!response.ok) throw new Error('Failed to fetch invoice');
      
      const data = await response.json();
      if (data && data.length > 0) {
        const invoiceData = data[0];
        let items: InvoiceItem[] = [];
        
        try {
          const rawItems = typeof invoiceData.items === 'string' 
            ? JSON.parse(invoiceData.items) 
            : invoiceData.items;
          
          if (Array.isArray(rawItems)) {
            items = rawItems.map((item, idx) => {
              const itemName = item.name || item.description || 'Item';
              return {
                name: itemName,
                quantity: Number(item.quantity) || 1,
                unit_price: Number(item.unit_price) || Number(item.price) || 0,
                total: Number(item.total) || (Number(item.quantity) * (Number(item.unit_price) || Number(item.price))) || 0,
                id: item.id || idx.toString(),
              };
            });
          }
        } catch (err) {
          console.error('Error parsing items:', err);
        }
        
        const calculatedSubtotal = items.reduce((sum, item) => sum + item.total, 0);
        const calculatedTotal = calculatedSubtotal - (Number(invoiceData.discount) || 0);
        
        const invoiceObj = { 
          ...invoiceData, 
          items,
          subtotal: Number(invoiceData.subtotal) || calculatedSubtotal,
          discount: Number(invoiceData.discount) || 0,
          total: Number(invoiceData.total) || calculatedTotal,
          status: invoiceData.status || 'draft'
        };
        
        setInvoice(invoiceObj);
        await AsyncStorage.setItem(`@cache:invoice:${id}`, JSON.stringify(invoiceObj));
        cachedInvoice = invoiceObj;
        cachedInvoiceId = id;
        console.log('✅ Invoice loaded from Supabase');
        return true;
      } else {
        setError('notfound');
        return false;
      }
    } catch (err) {
      console.error('Error fetching invoice:', err);
      return false;
    }
  };

  // Main load function
  const loadInvoice = async () => {
    setLoading(true);
    setError(null);
    
    // STEP 1: Try memory cache
    const foundInMemory = findInvoiceInGlobalCache();
    if (foundInMemory) {
      console.log('✅ Found invoice in memory cache');
      setLoading(false);
      const networkState = await NetInfo.fetch();
      if (networkState.isConnected) {
        fetchFromSupabase();
      }
      return;
    }
    
    // STEP 2: Try AsyncStorage
    const foundInStorage = await loadFromAsyncStorage();
    if (foundInStorage) {
      console.log('✅ Found invoice in AsyncStorage');
      setLoading(false);
      const networkState = await NetInfo.fetch();
      if (networkState.isConnected) {
        fetchFromSupabase();
      }
      return;
    }
    
    // STEP 3: Fetch from network
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      setError('offline');
      setLoading(false);
      return;
    }
    
    await fetchFromSupabase();
    setLoading(false);
  };

  const onRefresh = async () => {
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      Alert.alert('No Connection', 'Please check your internet connection.');
      setRefreshing(false);
      return;
    }
    setRefreshing(true);
    await fetchFromSupabase();
    setRefreshing(false);
  };

  useEffect(() => {
    if (id) {
      loadInvoice();
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }).start();
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      if (id && invoice) {
        console.log('📍 Invoice detail focused');
        NetInfo.fetch().then(networkState => {
          if (networkState.isConnected) {
            fetchFromSupabase();
          }
        });
      }
      return () => {};
    }, [id, invoice])
  );

  const updateInvoiceStatus = async (newStatus: Invoice['status']) => {
    if (!invoice) return;
    
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      Alert.alert('No Connection', 'Please check your internet connection to update status.');
      return;
    }
    
    Alert.alert(
      'Update Status',
      `Mark this invoice as ${newStatus.toUpperCase()}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            try {
              setUpdatingStatus(true);
              await fetch(`${SUPABASE_URL}/rest/v1/invoices?id=eq.${invoice.id}`, {
                method: 'PATCH',
                headers: {
                  'apikey': SUPABASE_KEY,
                  'Authorization': `Bearer ${SUPABASE_KEY}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ status: newStatus }),
              });
              const updatedInvoice = { ...invoice, status: newStatus };
              setInvoice(updatedInvoice);
              await AsyncStorage.setItem(`@cache:invoice:${invoice.id}`, JSON.stringify(updatedInvoice));
              if (cachedInvoiceId === invoice.id) cachedInvoice = updatedInvoice;
              const globalIndex = globalInvoicesCache.findIndex(inv => inv.id === invoice.id);
              if (globalIndex !== -1) {
                globalInvoicesCache[globalIndex] = updatedInvoice;
              }
              setShowUpdateSuccessModal(true);
              setTimeout(() => setShowUpdateSuccessModal(false), 2000);
            } catch (err) {
              Alert.alert('Error', 'Failed to update invoice status');
            } finally {
              setUpdatingStatus(false);
            }
          },
        },
      ]
    );
  };

  const deleteInvoice = async () => {
    if (!invoice) return;
    
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      Alert.alert('No Connection', 'Please check your internet connection to delete.');
      return;
    }
    
    setDeleting(true);
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/invoices?id=eq.${invoice.id}`, {
        method: 'DELETE',
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        await AsyncStorage.removeItem(`@cache:invoice:${invoice.id}`);
        if (cachedInvoiceId === invoice.id) {
          cachedInvoice = null;
          cachedInvoiceId = null;
        }
        const globalIndex = globalInvoicesCache.findIndex(inv => inv.id === invoice.id);
        if (globalIndex !== -1) {
          globalInvoicesCache.splice(globalIndex, 1);
        }
        
        setShowDeleteModal(false);
        setShowSuccessModal(true);
        setTimeout(() => {
          setShowSuccessModal(false);
          router.replace('/');
        }, 2000);
      } else {
        throw new Error('Failed to delete invoice');
      }
    } catch (err) {
      Alert.alert('Error', 'Failed to delete invoice. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const formatCurrency = (amount: number) => {
    const safeAmount = Number(amount) || 0;
    return `KES ${safeAmount.toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-KE', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch (error) {
      return dateString;
    }
  };

  const getStatusStyle = (status: string) => {
    const s = status.toLowerCase();
    if (s === 'paid') return { color: colors.success, bg: `${colors.success}15`, border: colors.success, icon: 'check-circle' };
    if (s === 'pending') return { color: colors.warning, bg: `${colors.warning}15`, border: colors.warning, icon: 'clock' };
    if (s === 'overdue') return { color: colors.error, bg: `${colors.error}15`, border: colors.error, icon: 'exclamation-triangle' };
    return { color: colors.textMuted, bg: 'transparent', border: colors.border, icon: 'file' };
  };

  const generateInvoiceHTML = (invoiceData: Invoice, theme: 'default' | 'modern') => {
    const statusStyle = getStatusStyle(invoiceData.status);
    
    const themeColors = theme === 'default' 
      ? { primary: '#001F3D', secondary: '#4ea8de', accent: '#001F3D' }
      : { primary: '#000000', secondary: '#6B7280', accent: '#000000' };
    
    const subtotal = invoiceData.subtotal || invoiceData.items.reduce((sum, item) => sum + item.total, 0);
    const discount = invoiceData.discount || 0;
    const total = subtotal - discount;

    const itemsHTML = invoiceData.items.map((item, index) => `
      <tr>
        <td style="padding: 12px; border: 1px solid #ddd; text-align: center; font-size: 13px;">${index + 1}</td>
        <td style="padding: 12px; border: 1px solid #ddd; font-size: 13px;">
          <strong>${item.name}</strong>
        </td>
        <td style="padding: 12px; border: 1px solid #ddd; text-align: center; font-size: 13px;">${item.quantity}</td>
        <td style="padding: 12px; border: 1px solid #ddd; text-align: right; font-size: 13px;">${formatCurrency(item.unit_price)}</td>
        <td style="padding: 12px; border: 1px solid #ddd; text-align: right; font-size: 13px; font-weight: bold;">${formatCurrency(item.total)}</td>
      </tr>
    `).join('');

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Invoice #${invoiceData.invoice_number}</title>
        <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css" rel="stylesheet">
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: Arial, sans-serif; margin: 0; padding: 40px; background-color: #f4f4f4; }
          .container { width: 100%; max-width: 900px; background: #fff; margin: 0 auto; padding: 30px; box-shadow: 0 0 10px rgba(0, 0, 0, 0.1); position: relative; }
          .header { position: relative; padding: 20px; margin-bottom: 20px; }
          .header::before { content: ""; position: absolute; top: 0; left: 0; width: 70%; height: 100px; background: ${themeColors.primary}; clip-path: polygon(0 0, 100% 0, 85% 100%, 0% 100%); }
          .header::after { content: ""; position: absolute; top: 0; right: 0; width: 60%; height: 100px; background: ${themeColors.secondary}; clip-path: polygon(15% 0, 100% 0, 100% 100%, 0 100%); }
          .header-content { position: relative; display: flex; justify-content: space-between; align-items: center; z-index: 2; }
          .logo { font-size: 28px; font-weight: bold; color: white; position: relative; padding-left: 20px; }
          .company-info { text-align: right; color: white; position: relative; padding-right: 20px; font-size: 14px; line-height: 1.5; }
          .invoice-title { background: ${themeColors.primary}; color: #fff; padding: 15px; text-align: center; font-size: 28px; font-weight: bold; margin: 20px 0; }
          .details { display: flex; justify-content: space-between; margin-bottom: 30px; }
          .bill-to { flex: 1; }
          .invoice-details { flex: 1; text-align: right; }
          .details strong { font-size: 14px; }
          .details p { margin: 8px 0; font-size: 14px; }
          .table-container { width: 100%; margin-bottom: 30px; overflow-x: auto; }
          table { width: 100%; border-collapse: collapse; }
          th { background: ${themeColors.primary}; color: #fff; padding: 14px 12px; text-align: center; font-size: 14px; font-weight: bold; border: 1px solid #ddd; }
          td { padding: 12px; border: 1px solid #ddd; text-align: center; font-size: 13px; }
          .total-row { font-weight: bold; background: #f9fafb; }
          .total-section { text-align: right; margin-top: 20px; padding-top: 20px; border-top: 2px solid #ddd; }
          .footer { position: relative; margin-top: 40px; height: 80px; display: flex; align-items: center; justify-content: space-between; color: white; font-weight: bold; padding: 0 20px; z-index: 2; overflow: hidden; }
          .footer::before { content: ""; position: absolute; left: 0; width: 70%; height: 100%; background: ${themeColors.secondary}; clip-path: polygon(0 0, 100% 0, 85% 100%, 0% 100%); z-index: -1; }
          .footer::after { content: ""; position: absolute; right: 0; width: 50%; height: 100%; background: ${themeColors.primary}; clip-path: polygon(15% 0, 100% 0, 100% 100%, 0 100%); z-index: -1; }
          .footer-left, .footer-right { position: relative; font-size: 13px; padding: 0 20px; }
          .status-badge { display: inline-flex; align-items: center; gap: 8px; padding: 8px 16px; border-radius: 9999px; font-size: 13px; font-weight: 600; background: ${statusStyle.bg}; color: ${statusStyle.color}; border: 1px solid ${statusStyle.border}; margin-bottom: 20px; }
          @media print { body { padding: 0; background: white; } .container { box-shadow: none; margin: 0; width: 100%; padding: 20px; } }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <div class="header-content">
              <div class="logo">Aksa Genset Services</div>
              <div class="company-info">P.O. Box 65516-00600, Nairobi <br> Phone: 0722222257 <br> Contact: Mr. Peter Kamau</div>
            </div>
          </div>
          <div class="status-badge"><i class="fas fa-${statusStyle.icon}" style="font-size: 12px;"></i><span>${invoiceData.status.toUpperCase()}</span></div>
          <div class="invoice-title">INVOICE</div>
          <div class="details">
            <div class="bill-to">
              <p><strong>Bill To:</strong> ${invoiceData.client_name || 'Client Name'}</p>
              ${invoiceData.client_email ? `<p><strong>Email:</strong> ${invoiceData.client_email}</p>` : ''}
              ${invoiceData.client_phone ? `<p><strong>Phone:</strong> ${invoiceData.client_phone}</p>` : ''}
              ${invoiceData.client_address ? `<p><strong>Address:</strong> ${invoiceData.client_address}</p>` : ''}
            </div>
            <div class="invoice-details">
              <p><strong>Invoice No:</strong> ${invoiceData.invoice_number}</p>
              <p><strong>Date:</strong> ${formatDate(invoiceData.issue_date)}</p>
              <p><strong>Due Date:</strong> ${formatDate(invoiceData.due_date)}</p>
              <p><strong>Terms:</strong> Cash / Cheque / M-PESA</p>
            </div>
          </div>
          <div class="table-container">
            <table>
              <thead>
                <tr><th style="width: 5%;">#</th><th style="width: 55%;">Item</th><th style="width: 10%;">Qty</th><th style="width: 15%;">Unit Price (KES)</th><th style="width: 15%;">Total (KES)</th></tr>
              </thead>
              <tbody>
                ${itemsHTML}
                ${discount > 0 ? `<tr class="total-row"><td colspan="4" style="text-align: right; font-weight: bold;">Subtotal</td><td style="text-align: right; font-weight: bold;">${formatCurrency(subtotal)}</td><tr><tr class="total-row"><td colspan="4" style="text-align: right; font-weight: bold;">Discount</td><td style="text-align: right; font-weight: bold; color: #dc2626;">- ${formatCurrency(discount)}</td></tr>` : ''}
                <tr class="total-row"><td colspan="4" style="text-align: right; font-size: 16px; font-weight: bold;">Total Amount</td><td style="text-align: right; font-size: 18px; font-weight: bold; color: ${themeColors.secondary};">${formatCurrency(total)}</td></tr>
              </tbody>
            </table>
          </div>
          ${invoiceData.notes ? `<div class="notes-section"><div class="notes-title"><i class="fas fa-sticky-note"></i> Notes</div><div class="notes-text">${invoiceData.notes.replace(/\n/g, '<br>')}</div></div>` : ''}
          <div class="total-section"><div class="total-row-custom"><span class="total-label">Thank you for your business!</span></div></div>
          <div class="footer"><div class="footer-left">Contact: info@aksagensetservices.co.ke</div><div class="footer-right">Phone: 0722222257</div></div>
        </div>
      </body>
      </html>
    `;
  };

  const handleDownloadPDF = async (theme: 'default' | 'modern') => {
    if (!invoice) return;
    
    setDownloadingPdf(true);
    setShowTemplateModal(false);
    
    try {
      const htmlContent = generateInvoiceHTML(invoice, theme);
      const { uri } = await Print.printToFileAsync({ html: htmlContent });
      await Sharing.shareAsync(uri);
    } catch (err) {
      Alert.alert('Error', 'Failed to generate PDF');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const shareInvoice = async () => {
    if (!invoice) return;
    try {
      await Share.share({
        message: `Invoice ${invoice.invoice_number}\nClient: ${invoice.client_name}\nTotal: ${formatCurrency(invoice.total)}\nStatus: ${invoice.status.toUpperCase()}`,
        title: `Invoice ${invoice.invoice_number}`,
      });
    } catch (err) {
      console.error('Error sharing:', err);
    }
  };

  // Offline Error Screen
  if (error === 'offline') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
        <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
          <TouchableOpacity onPress={() => router.back()} style={[styles.backButton, { backgroundColor: `${colors.text}10` }]}>
            <Icon name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Invoice Details</Text>
          <View style={{ width: 32 }} />
        </View>
        <View style={styles.errorContainer}>
          <Icon name="wifi-slash" size={60} color={colors.warning} />
          <Text style={[styles.errorTitle, { color: colors.text, fontFamily: 'Orbitron-Bold', marginTop: 20 }]}>No Internet Connection</Text>
          <Text style={[styles.errorMessage, { color: colors.textMuted, fontFamily: 'Orbitron-Regular', marginTop: 8 }]}>
            Please check your internet connection and try again.
          </Text>
          <TouchableOpacity 
            style={[styles.errorBackButton, { backgroundColor: colors.primary, marginTop: 24 }]} 
            onPress={loadInvoice}
          >
            <Text style={[styles.errorBackButtonText, { fontFamily: 'Orbitron-Bold', fontSize: 14, color: '#FFFFFF' }]}>Try Again</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.goBackButton, { borderColor: colors.border, marginTop: 12, backgroundColor: colors.card }]} 
            onPress={() => router.back()}
          >
            <Text style={[styles.goBackButtonText, { color: colors.text, fontFamily: 'Orbitron-Medium', fontSize: 14 }]}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Not Found Error Screen
  if (error === 'notfound') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
        <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
          <TouchableOpacity onPress={() => router.back()} style={[styles.backButton, { backgroundColor: `${colors.text}10` }]}>
            <Icon name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Invoice Details</Text>
          <View style={{ width: 32 }} />
        </View>
        <View style={styles.errorContainer}>
          <Icon name="file-invoice" size={60} color={colors.error} />
          <Text style={[styles.errorTitle, { color: colors.text, fontFamily: 'Orbitron-Bold', marginTop: 20 }]}>Invoice Not Found</Text>
          <Text style={[styles.errorMessage, { color: colors.textMuted, fontFamily: 'Orbitron-Regular', marginTop: 8 }]}>
            The invoice you're looking for doesn't exist or has been deleted.
          </Text>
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

  // Loading state - show shimmer
  if (loading && !invoice) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
        <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
          <TouchableOpacity onPress={() => router.back()} style={[styles.backButton, { backgroundColor: `${colors.text}10` }]}>
            <Icon name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Invoice Details</Text>
          <View style={{ width: 32 }} />
        </View>
        
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <ShimmerStatusBadge isDark={isDark} />
          <ShimmerInvoiceInfoCard isDark={isDark} />
          <ShimmerTotalAmountCard isDark={isDark} />
          <ShimmerClientCard isDark={isDark} />
          <ShimmerItemsCard isDark={isDark} />
          <ShimmerNotesCard isDark={isDark} />
          <View style={{ height: 80 }} />
        </ScrollView>
        
        <View style={[styles.bottomButtons, { borderTopColor: colors.border, backgroundColor: colors.background, paddingBottom: insets.bottom + 12 }]}>
          <View style={[styles.actionButton, { backgroundColor: colors.card, borderColor: colors.border, opacity: 0.5 }]}>
            <Icon name="edit" size={16} color={colors.text} />
            <Text style={[styles.actionButtonText, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>Edit Invoice</Text>
          </View>
          <View style={[styles.actionButton, { backgroundColor: isDark ? '#FFFFFF' : '#1F2937', opacity: 0.5 }]}>
            <Icon name="download" size={16} color={isDark ? '#1F2937' : '#FFFFFF'} />
            <Text style={[styles.actionButtonText, { color: isDark ? '#1F2937' : '#FFFFFF', fontFamily: 'Orbitron-Medium' }]}>Download PDF</Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (!invoice) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
        <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
          <TouchableOpacity onPress={() => router.back()} style={[styles.backButton, { backgroundColor: `${colors.text}10` }]}>
            <Icon name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Invoice Details</Text>
          <View style={{ width: 32 }} />
        </View>
        <View style={styles.errorContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.errorMessage, { color: colors.textMuted, fontFamily: 'Orbitron-Regular', marginTop: 16 }]}>Loading...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const statusStyle = getStatusStyle(invoice.status);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      
      <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
        <TouchableOpacity onPress={() => router.back()} style={[styles.backButton, { backgroundColor: `${colors.text}10` }]}>
          <Icon name="arrow-left" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Invoice Details</Text>
        <TouchableOpacity onPress={() => setShowMenuModal(true)} style={[styles.iconButton, { backgroundColor: `${colors.text}10` }]}>
          <Icon name="bars" size={20} color={colors.text} />
        </TouchableOpacity>
      </View>

      <Animated.ScrollView 
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 80 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.text} />}
        style={{ opacity: fadeAnim }}
      >
        <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg, borderColor: statusStyle.border }]}>
          <Icon name={statusStyle.icon} size={14} color={statusStyle.color} />
          <Text style={[styles.statusBadgeText, { color: statusStyle.color, fontFamily: 'Orbitron-SemiBold' }]}>
            {invoice.status.toUpperCase()}
          </Text>
          {invoice.status !== 'paid' && (
            <TouchableOpacity 
              style={[styles.statusAction, { backgroundColor: `${colors.success}20` }]}
              onPress={() => updateInvoiceStatus('paid')}
              disabled={updatingStatus}
            >
              <Icon name="check" size={12} color={colors.success} />
              <Text style={[styles.statusActionText, { color: colors.success, fontFamily: 'Orbitron-SemiBold' }]}>Mark Paid</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
          <View style={styles.cardRow}>
            <View style={styles.cardColumn}>
              <Text style={[styles.cardLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Invoice Number</Text>
              <Text style={[styles.cardValue, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{invoice.invoice_number}</Text>
            </View>
            <View style={styles.cardColumn}>
              <Text style={[styles.cardLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Issue Date</Text>
              <Text style={[styles.cardValue, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>{new Date(invoice.issue_date).toLocaleDateString()}</Text>
            </View>
            <View style={styles.cardColumn}>
              <Text style={[styles.cardLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Due Date</Text>
              <Text style={[styles.cardValue, { color: invoice.status === 'overdue' ? colors.error : colors.text, fontFamily: 'Orbitron-Medium' }]}>{new Date(invoice.due_date).toLocaleDateString()}</Text>
            </View>
          </View>
        </View>

        <View style={[styles.totalCard, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
          <Text style={[styles.totalLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Total Amount:</Text>
          <Text style={[styles.totalAmount, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(invoice.total)}</Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
          <View style={styles.cardHeader}>
            <Icon name="user" size={16} color={colors.textMuted} />
            <Text style={[styles.cardTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Client Information</Text>
          </View>
          
          <View style={styles.infoRow}>
            <Icon name="user" size={14} color={colors.textMuted} style={styles.infoIcon} />
            <Text style={[styles.infoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Client:</Text>
            <Text style={[styles.infoValue, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{invoice.client_name}</Text>
          </View>
          
          {invoice.client_email && (
            <View style={styles.infoRow}>
              <Icon name="envelope" size={14} color={colors.textMuted} style={styles.infoIcon} />
              <Text style={[styles.infoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Email:</Text>
              <TouchableOpacity onPress={() => Linking.openURL(`mailto:${invoice.client_email}`)}>
                <Text style={[styles.infoValue, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{invoice.client_email}</Text>
              </TouchableOpacity>
            </View>
          )}
          
          {invoice.client_phone && (
            <View style={styles.infoRow}>
              <Icon name="phone" size={14} color={colors.textMuted} style={styles.infoIcon} />
              <Text style={[styles.infoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Phone:</Text>
              <TouchableOpacity onPress={() => Linking.openURL(`tel:${invoice.client_phone}`)}>
                <Text style={[styles.infoValue, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{invoice.client_phone}</Text>
              </TouchableOpacity>
            </View>
          )}
          
          {invoice.client_address && (
            <View style={styles.infoRow}>
              <Icon name="location-dot" size={14} color={colors.textMuted} style={styles.infoIcon} />
              <Text style={[styles.infoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Address:</Text>
              <Text style={[styles.infoValue, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{invoice.client_address}</Text>
            </View>
          )}
        </View>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
          <View style={styles.cardHeader}>
            <Icon name="shopping-bag" size={16} color={colors.textMuted} />
            <Text style={[styles.cardTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Order Items</Text>
            <View style={[styles.itemCount, { backgroundColor: `${colors.textMuted}15` }]}>
              <Text style={[styles.itemCountText, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>{invoice.items.length} items</Text>
            </View>
          </View>

          {/* Horizontal Scroll with indicator */}
          <View>
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={true}
              persistentScrollbar={true}
              contentContainerStyle={styles.itemsTableContainer}
            >
              <View>
                <View style={[styles.tableHeader, { borderBottomColor: colors.border }]}>
                  <Text style={[styles.tableHeaderText, styles.colItem, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Item</Text>
                  <Text style={[styles.tableHeaderText, styles.colQty, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Qty</Text>
                  <Text style={[styles.tableHeaderText, styles.colPrice, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Price (KES)</Text>
                  <Text style={[styles.tableHeaderText, styles.colTotal, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Total (KES)</Text>
                </View>

                {invoice.items.map((item, index) => (
                  <View key={item.id || index} style={[styles.itemRow, { borderBottomColor: colors.border }]}>
                    <View style={styles.colItem}>
                      <Text style={[styles.itemName, { color: colors.text, fontFamily: 'Orbitron-SemiBold' }]}>{item.name}</Text>
                    </View>
                    <Text style={[styles.colQty, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{item.quantity}</Text>
                    <Text style={[styles.colPrice, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{formatCurrency(item.unit_price)}</Text>
                    <Text style={[styles.colTotal, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(item.total)}</Text>
                  </View>
                ))}
              </View>
            </ScrollView>
            
            {/* Scroll indicator hint */}
            <View style={styles.scrollHint}>
              <Icon name="arrows-left-right" size={12} color={colors.textMuted} />
              <Text style={[styles.scrollHintText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Swipe horizontally to see all columns</Text>
            </View>
          </View>

          <View style={[styles.totalsContainer, { borderTopColor: colors.border }]}>
            <View style={styles.totalRow}>
              <Text style={[styles.totalRowLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Subtotal</Text>
              <Text style={[styles.totalRowValue, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{formatCurrency(invoice.subtotal)}</Text>
            </View>
            {invoice.discount > 0 && (
              <View style={styles.totalRow}>
                <Text style={[styles.totalRowLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Discount</Text>
                <Text style={[styles.totalRowValue, { color: colors.error, fontFamily: 'Orbitron-Regular' }]}>-{formatCurrency(invoice.discount)}</Text>
              </View>
            )}
            <View style={[styles.totalRow, styles.grandTotalRow]}>
              <Text style={[styles.grandTotalLabel, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Grand Total</Text>
              <Text style={[styles.grandTotalValue, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(invoice.total)}</Text>
            </View>
          </View>
        </View>

        {invoice.notes && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
            <View style={styles.cardHeader}>
              <Icon name="note-sticky" size={16} color={colors.textMuted} />
              <Text style={[styles.cardTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Notes</Text>
            </View>
            <Text style={[styles.notesText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{invoice.notes}</Text>
          </View>
        )}
      </Animated.ScrollView>

      {/* Fixed Bottom Buttons */}
      <View style={[styles.bottomButtons, { borderTopColor: colors.border, backgroundColor: colors.background, paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity 
          style={[styles.actionButton, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}
          onPress={() => router.push({ pathname: '/edit-invoice', params: { id: invoice.id } })}
        >
          <Icon name="edit" size={16} color={colors.text} />
          <Text style={[styles.actionButtonText, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>Edit Invoice</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.actionButton, styles.primaryButton, { backgroundColor: isDark ? '#FFFFFF' : '#1F2937' }]}
          onPress={() => setShowTemplateModal(true)}
          disabled={downloadingPdf}
        >
          {downloadingPdf ? (
            <ActivityIndicator size="small" color={isDark ? '#1F2937' : '#FFFFFF'} />
          ) : (
            <>
              <Icon name="download" size={16} color={isDark ? '#1F2937' : '#FFFFFF'} />
              <Text style={[styles.actionButtonText, { color: isDark ? '#1F2937' : '#FFFFFF', fontFamily: 'Orbitron-Medium' }]}>Download PDF</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Modals (keep as is from original) */}
      <Modal visible={showMenuModal} transparent animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowMenuModal(false)}>
          <View style={[styles.menuModal, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
            <TouchableOpacity style={[styles.menuItem, { borderBottomColor: colors.border }]} onPress={() => {
              setShowMenuModal(false);
              shareInvoice();
            }}>
              <Icon name="share-alt" size={16} color={colors.text} />
              <Text style={[styles.menuItemText, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>Share Invoice</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.menuItem, { borderBottomColor: colors.border }]} onPress={() => {
              setShowMenuModal(false);
              setShowTemplateModal(true);
            }}>
              <Icon name="file-pdf" size={16} color={colors.error} />
              <Text style={[styles.menuItemText, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>Download PDF</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.menuItem, { borderBottomColor: colors.border }]} onPress={() => {
              setShowMenuModal(false);
              setShowDeleteModal(true);
            }}>
              <Icon name="trash-alt" size={16} color={colors.error} />
              <Text style={[styles.menuItemText, { color: colors.error, fontFamily: 'Orbitron-Medium' }]}>Delete Invoice</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal visible={showDeleteModal} transparent animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowDeleteModal(false)}>
          <View style={[styles.deleteModalContent, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
            <View style={[styles.deleteModalIcon, { backgroundColor: `${colors.error}15` }]}>
              <Icon name="trash-alt" size={40} color={colors.error} />
            </View>
            <Text style={[styles.deleteModalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Delete Invoice</Text>
            <Text style={[styles.deleteModalMessage, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
              Are you sure you want to delete invoice #{invoice.invoice_number}? This action cannot be undone.
            </Text>
            <View style={styles.deleteModalActions}>
              <TouchableOpacity 
                style={[styles.deleteModalCancelButton, { borderColor: colors.border }]}
                onPress={() => setShowDeleteModal(false)}
              >
                <Text style={[styles.deleteModalCancelText, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.deleteModalConfirmButton, { backgroundColor: colors.error }]}
                onPress={deleteInvoice}
                disabled={deleting}
              >
                {deleting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={[styles.deleteModalConfirmText, { color: '#FFFFFF', fontFamily: 'Orbitron-Bold' }]}>Delete</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal visible={showSuccessModal} transparent animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1}>
          <View style={[styles.successModalContent, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
            <View style={[styles.successModalIcon, { backgroundColor: `${colors.success}15` }]}>
              <Icon name="check-circle" size={50} color={colors.success} />
            </View>
            <Text style={[styles.successModalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Invoice Deleted Successfully!</Text>
            <Text style={[styles.successModalMessage, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
              Invoice #{invoice?.invoice_number} has been permanently deleted.
            </Text>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal visible={showUpdateSuccessModal} transparent animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1}>
          <View style={[styles.successModalContent, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
            <View style={[styles.successModalIcon, { backgroundColor: `${colors.success}15` }]}>
              <Icon name="check-circle" size={50} color={colors.success} />
            </View>
            <Text style={[styles.successModalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Status Updated!</Text>
            <Text style={[styles.successModalMessage, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
              Invoice #{invoice?.invoice_number} is now {invoice?.status.toUpperCase()}.
            </Text>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal visible={showTemplateModal} transparent animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowTemplateModal(false)}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border, width: width - 40, maxWidth: 340 }, !isDark && lightShadow]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold', fontSize: 16 }]}>Select PDF Template</Text>
              <TouchableOpacity onPress={() => setShowTemplateModal(false)}>
                <Icon name="times" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            
            <View style={styles.templateOptions}>
              <TouchableOpacity 
                style={[styles.templateOption, { borderColor: colors.border, flexDirection: 'row', alignItems: 'center', padding: 12 }]}
                onPress={() => handleDownloadPDF('default')}
              >
                <View style={[styles.templatePreview, { width: 40, height: 40, borderRadius: 6, backgroundColor: '#001F3D', borderColor: '#E5E7EB', alignItems: 'center', justifyContent: 'center' }]}>
                  <View style={{ width: 20, height: 20, backgroundColor: '#4ea8de', borderRadius: 4 }} />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.templateName, { color: colors.text, fontFamily: 'Orbitron-Medium', fontSize: 14 }]}>Default Template</Text>
                  <Text style={[styles.templateDesc, { color: colors.textMuted, fontFamily: 'Orbitron-Regular', fontSize: 11 }]}>Dark Blue & Light Blue theme</Text>
                </View>
                <Icon name="chevron-right" size={14} color={colors.textMuted} />
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.templateOption, { borderColor: colors.border, flexDirection: 'row', alignItems: 'center', padding: 12 }]}
                onPress={() => handleDownloadPDF('modern')}
              >
                <View style={[styles.templatePreview, { width: 40, height: 40, borderRadius: 6, backgroundColor: '#000000', borderColor: '#333333', alignItems: 'center', justifyContent: 'center' }]}>
                  <View style={{ width: 20, height: 20, backgroundColor: '#6B7280', borderRadius: 4 }} />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.templateName, { color: colors.text, fontFamily: 'Orbitron-Medium', fontSize: 14 }]}>Modern Template</Text>
                  <Text style={[styles.templateDesc, { color: colors.textMuted, fontFamily: 'Orbitron-Regular', fontSize: 11 }]}>Black & Grey theme</Text>
                </View>
                <Icon name="chevron-right" size={14} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '600' },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: { paddingBottom: 0 },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  statusBadgeText: { fontSize: 11, fontWeight: '600', letterSpacing: 0.5 },
  statusAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statusActionText: { fontSize: 10, fontWeight: '600' },
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 14,
    borderRadius: 7,
    borderWidth: 1,
  },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  cardColumn: { flex: 1 },
  cardLabel: { fontSize: 10, marginBottom: 4 },
  cardValue: { fontSize: 14, fontWeight: '500' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  cardTitle: { fontSize: 14, fontWeight: '600', flex: 1 },
  totalCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 16,
    borderRadius: 7,
    borderWidth: 1,
  },
  totalLabel: { fontSize: 14, fontWeight: '500' },
  totalAmount: { fontSize: 22, fontWeight: '700' },
  infoRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  infoIcon: { width: 16, marginRight: 6 },
  infoLabel: { fontSize: 12, fontWeight: '500', width: 55, marginRight: 4 },
  infoValue: { fontSize: 12, flex: 1 },
  itemCount: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  itemCountText: { fontSize: 10, fontWeight: '500' },
  itemsTableContainer: { minWidth: 450 },
  tableHeader: { flexDirection: 'row', paddingBottom: 8, marginBottom: 8, borderBottomWidth: 1 },
  tableHeaderText: { fontSize: 10, fontWeight: '600' },
  itemRow: { flexDirection: 'row', paddingVertical: 10, borderBottomWidth: 0.5 },
  colItem: { width: 200, paddingRight: 10 },
  colQty: { width: 50, textAlign: 'center' },
  colPrice: { width: 100, textAlign: 'right', paddingRight: 10 },
  colTotal: { width: 100, textAlign: 'right' },
  itemName: { fontSize: 13, fontWeight: '600', marginBottom: 2 },
  totalsContainer: { marginTop: 12, paddingTop: 12, borderTopWidth: 1 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  totalRowLabel: { fontSize: 12 },
  totalRowValue: { fontSize: 12 },
  grandTotalRow: { marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#E5E7EB' },
  grandTotalLabel: { fontSize: 14, fontWeight: '700' },
  grandTotalValue: { fontSize: 18, fontWeight: '700' },
  notesText: { fontSize: 12, lineHeight: 18 },
  bottomButtons: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 7,
    borderWidth: 1,
  },
  primaryButton: { borderWidth: 0 },
  actionButtonText: { fontSize: 13, fontWeight: '500' },
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  errorTitle: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  errorMessage: { fontSize: 14, textAlign: 'center', paddingHorizontal: 20 },
  errorBackButton: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 7 },
  errorBackButtonText: { fontSize: 14, fontWeight: '600' },
  goBackButton: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 7, borderWidth: 1 },
  goBackButtonText: { fontSize: 14, fontWeight: '500' },
  scrollHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 8,
  },
  scrollHintText: {
    fontSize: 11,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  menuModal: {
    position: 'absolute',
    top: 100,
    right: 16,
    width: 180,
    borderRadius: 7,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderBottomWidth: 0.5,
  },
  menuItemText: { fontSize: 13, fontWeight: '500' },
  modalContent: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 14, fontWeight: '600' },
  templateOptions: { padding: 12, gap: 8 },
  templateOption: { borderRadius: 8, borderWidth: 1 },
  templatePreview: { width: 40, height: 40, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  templateName: { fontSize: 14, fontWeight: '600' },
  templateDesc: { fontSize: 11 },
  deleteModalContent: {
    width: width - 40,
    maxWidth: 340,
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  deleteModalIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  deleteModalTitle: { fontSize: 20, fontWeight: '700', marginBottom: 12 },
  deleteModalMessage: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  deleteModalActions: { flexDirection: 'row', gap: 12, width: '100%' },
  deleteModalCancelButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  deleteModalCancelText: { fontSize: 14, fontWeight: '600' },
  deleteModalConfirmButton: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  deleteModalConfirmText: { fontSize: 14, fontWeight: '700' },
  successModalContent: {
    width: width - 40,
    maxWidth: 340,
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  successModalIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  successModalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12, textAlign: 'center' },
  successModalMessage: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
});