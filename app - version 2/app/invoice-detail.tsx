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
  Alert,
  Modal,
  ActivityIndicator,
  Share,
  Platform,
  Linking,
  TextInput,
  Animated,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Icon from 'react-native-vector-icons/FontAwesome6';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from './contexts/ThemeContext';

// Import your existing PDF generator from services folder
import { generateInvoiceHTML } from './services/pdfGenerator';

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

// Shimmer Components - Now dynamic with theme
const ShimmerLine = ({ width, height, style, borderRadius = 8, colors }: { width: number | string; height: number; style?: any; borderRadius?: number; colors: any }) => {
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
          backgroundColor: colors.isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)',
          transform: [{ translateX }],
        }}
      />
    </View>
  );
};

export default function InvoiceDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const { colors, isDark } = useTheme();
  
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [updating, setUpdating] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Network state
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);
  const [networkAlertType, setNetworkAlertType] = useState<'error' | 'success'>('error');
  const networkAlertAnim = useRef(new Animated.Value(0)).current;

  // Shimmer Info Card
  const ShimmerInfoCard = () => (
    <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <ShimmerLine width={150} height={28} borderRadius={8} colors={colors} />
        <ShimmerLine width={80} height={28} borderRadius={20} colors={colors} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 20, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <ShimmerLine width={16} height={16} borderRadius={4} colors={colors} />
        <ShimmerLine width={180} height={20} borderRadius={6} colors={colors} />
      </View>
      <View style={{ flexDirection: 'row', gap: 20, marginBottom: 20 }}>
        <View style={{ flex: 1 }}>
          <ShimmerLine width={40} height={12} borderRadius={4} colors={colors} style={{ marginBottom: 6 }} />
          <ShimmerLine width={100} height={16} borderRadius={6} colors={colors} />
        </View>
        <View style={{ flex: 1 }}>
          <ShimmerLine width={40} height={12} borderRadius={4} colors={colors} style={{ marginBottom: 6 }} />
          <ShimmerLine width={100} height={16} borderRadius={6} colors={colors} />
        </View>
      </View>
      <View style={{ gap: 12 }}>
        {[1, 2, 3].map((i) => (
          <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <ShimmerLine width={100} height={16} borderRadius={4} colors={colors} />
            <ShimmerLine width={120} height={18} borderRadius={4} colors={colors} />
          </View>
        ))}
        <ShimmerLine width={80} height={24} borderRadius={12} colors={colors} style={{ marginTop: 4 }} />
      </View>
    </View>
  );

  // Shimmer Section Card
  const ShimmerSectionCard = () => (
    <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <ShimmerLine width={18} height={18} borderRadius={4} colors={colors} />
        <ShimmerLine width={120} height={20} borderRadius={6} colors={colors} />
      </View>
      <ShimmerLine width="100%" height={100} borderRadius={8} colors={colors} />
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
            fetchInvoice();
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

  const fetchInvoice = async () => {
    if (!id) return;
    
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      setLoading(false);
      return;
    }
    
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/invoices?id=eq.${id}`, {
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
      if (data && data.length > 0) {
        setInvoice(data[0]);
        const remaining = data[0].total - (data[0].paid_amount || 0);
        setPaymentAmount(remaining.toString());
      } else {
        Alert.alert('Error', 'Invoice not found');
        router.back();
      }
    } catch (error) {
      console.error('Error fetching invoice:', error);
      Alert.alert('Error', 'Failed to load invoice details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoice();
  }, [id]);

  const formatCurrency = (amount: number) => {
    return `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2 })}`;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-KE', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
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

  const getDaysUntilDue = () => {
    if (!invoice) return 0;
    const dueDate = new Date(invoice.due_date);
    const today = new Date();
    const diffTime = dueDate.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  const isInvoiceOverdue = () => {
    if (!invoice || invoice.status === 'paid') return false;
    return getDaysUntilDue() < 0;
  };

  const prepareInvoiceDataForPDF = () => {
    if (!invoice) return null;
    
    const subtotal = invoice.subtotal || invoice.items.reduce((sum, item) => sum + item.total, 0);
    
    return {
      invoiceNumber: invoice.invoice_number,
      clientName: invoice.client_name,
      clientEmail: invoice.client_email,
      clientPhone: invoice.client_phone,
      clientAddress: invoice.client_address,
      clientCompany: invoice.client_company,
      issueDate: invoice.issue_date,
      dueDate: invoice.due_date,
      items: invoice.items.map(item => ({
        description: item.description,
        quantity: item.quantity,
        price: item.price,
        total: item.total,
      })),
      discount: invoice.discount || 0,
      subtotal: subtotal,
      total: invoice.total,
      notes: invoice.notes || '',
      terms: invoice.terms || [],
      status: invoice.status,
      paidAmount: invoice.paid_amount || 0,
      paymentMethod: invoice.payment_method || '',
    };
  };

  const handleDownloadPdf = async () => {
    if (!invoice) return;
    
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      return;
    }
    
    setDownloadingPdf(true);
    setShowActionsModal(false);
    
    try {
      const invoiceData = prepareInvoiceDataForPDF();
      if (!invoiceData) {
        throw new Error('Failed to prepare invoice data');
      }

      const htmlContent = generateInvoiceHTML(invoiceData);
      const { uri } = await Print.printToFileAsync({
        html: htmlContent,
        base64: false,
      });

      const fileName = `Invoice_${invoice.invoice_number.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
      
      if (Platform.OS === 'web') {
        const response = await fetch(uri);
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
        
        Alert.alert('PDF Downloaded!', `Invoice saved as: ${fileName}`, [{ text: 'OK' }]);
      } else {
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(uri, {
            mimeType: 'application/pdf',
            dialogTitle: `Invoice ${invoice.invoice_number}`,
            UTI: 'com.adobe.pdf',
          });
        } else {
          Alert.alert('PDF Generated!', `Invoice saved to: ${uri}`, [{ text: 'OK' }]);
        }
      }
    } catch (error: any) {
      console.error('Error generating PDF:', error);
      Alert.alert('Error', `Failed to generate PDF: ${error.message}`);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleSharePdf = async () => {
    if (!invoice) return;
    
    setDownloadingPdf(true);
    
    try {
      const invoiceData = prepareInvoiceDataForPDF();
      if (!invoiceData) {
        throw new Error('Failed to prepare invoice data');
      }

      const htmlContent = generateInvoiceHTML(invoiceData);
      const { uri } = await Print.printToFileAsync({
        html: htmlContent,
        base64: false,
      });

      if (Platform.OS === 'web') {
        const response = await fetch(uri);
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Invoice_${invoice.invoice_number}.pdf`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      } else {
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(uri, {
            mimeType: 'application/pdf',
            dialogTitle: `Invoice ${invoice.invoice_number}`,
            UTI: 'com.adobe.pdf',
          });
        } else {
          Alert.alert('Error', 'Sharing is not available on this device');
        }
      }
    } catch (error: any) {
      console.error('Error sharing PDF:', error);
      Alert.alert('Error', `Failed to share PDF: ${error.message}`);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePrint = async () => {
    if (!invoice) return;
    
    try {
      const invoiceData = prepareInvoiceDataForPDF();
      if (!invoiceData) {
        throw new Error('Failed to prepare invoice data');
      }

      const htmlContent = generateInvoiceHTML(invoiceData);
      
      if (Platform.OS === 'web') {
        const printWindow = window.open('', '_blank');
        if (printWindow) {
          printWindow.document.write(htmlContent);
          printWindow.document.close();
          printWindow.focus();
          printWindow.print();
          printWindow.close();
        }
      } else {
        await Print.printAsync({
          html: htmlContent,
          orientation: 'portrait',
        });
      }
    } catch (error: any) {
      console.error('Print error:', error);
      Alert.alert('Error', 'Failed to print invoice');
    }
  };

  const handleAction = async (action: string) => {
    setShowActionsModal(false);
    
    switch (action) {
      case 'edit':
        Alert.alert('Info', 'Edit feature coming soon!');
        break;
      case 'share':
        await handleShare();
        break;
      case 'download':
        await handleDownloadPdf();
        break;
      case 'duplicate':
        await handleDuplicate();
        break;
      case 'delete':
        handleDelete();
        break;
      case 'mark_paid':
        setShowPaymentModal(true);
        break;
      case 'send_email':
        await handleSendEmail();
        break;
      case 'print':
        await handlePrint();
        break;
      case 'share_pdf':
        await handleSharePdf();
        break;
    }
  };

  const handleShare = async () => {
    if (!invoice) return;
    
    try {
      const shareContent = {
        title: `Invoice ${invoice.invoice_number}`,
        message: `Invoice ${invoice.invoice_number} for ${invoice.client_name}\nAmount: ${formatCurrency(invoice.total)}\nDue: ${formatDate(invoice.due_date)}`,
        url: `https://your-app.com/invoice/${invoice.id}`,
      };
      
      if (Platform.OS === 'web') {
        if (navigator.share) {
          await navigator.share(shareContent);
        } else {
          alert(`Invoice ${invoice.invoice_number}\nClient: ${invoice.client_name}\nAmount: ${formatCurrency(invoice.total)}`);
        }
      } else {
        const result = await Share.share(shareContent);
        if (result.action === Share.sharedAction) {
          console.log('Shared successfully');
        }
      }
    } catch (error) {
      console.error('Share error:', error);
      Alert.alert('Error', 'Failed to share invoice');
    }
  };

  const handleDuplicate = async () => {
    if (!invoice) return;
    
    Alert.alert(
      'Duplicate Invoice',
      'Create a copy of this invoice?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Duplicate', 
          onPress: async () => {
            try {
              const invoiceNumber = `INV-${new Date().getFullYear()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;
              
              const duplicateInvoice = {
                ...invoice,
                invoice_number: invoiceNumber,
                status: 'draft',
                paid_amount: 0,
                paid_date: null,
                issue_date: new Date().toISOString().split('T')[0],
                due_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              };
              
              delete duplicateInvoice.id;
              
              const response = await fetch(`${SUPABASE_URL}/rest/v1/invoices`, {
                method: 'POST',
                headers: {
                  'apikey': SUPABASE_KEY,
                  'Authorization': `Bearer ${SUPABASE_KEY}`,
                  'Content-Type': 'application/json',
                  'Prefer': 'return=representation',
                },
                body: JSON.stringify(duplicateInvoice),
              });

              if (response.ok) {
                const newInvoice = await response.json();
                Alert.alert(
                  'Success', 
                  'Invoice duplicated successfully!',
                  [
                    { 
                      text: 'View Copy', 
                      onPress: () => router.replace({ 
                        pathname: '/invoice-detail', 
                        params: { id: newInvoice[0]?.id } 
                      })
                    },
                    { text: 'OK', style: 'default' }
                  ]
                );
              } else {
                throw new Error('Duplicate failed');
              }
            } catch (error: any) {
              Alert.alert('Error', `Failed to duplicate invoice: ${error.message}`);
            }
          }
        }
      ]
    );
  };

  const handleDelete = () => {
    if (!invoice) return;
    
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
                  'Prefer': 'return=minimal',
                },
              });

              if (response.ok) {
                Alert.alert('Success', 'Invoice deleted successfully!');
                router.replace('/invoices');
              } else {
                throw new Error('Delete failed');
              }
            } catch (error: any) {
              Alert.alert('Error', `Failed to delete invoice: ${error.message}`);
            }
          }
        }
      ]
    );
  };

  const handleSendEmail = async () => {
    if (!invoice) return;
    
    const email = invoice.client_email;
    if (!email) {
      Alert.alert('Error', 'Client email is required to send invoice');
      return;
    }
    
    setDownloadingPdf(true);
    try {
      const invoiceData = prepareInvoiceDataForPDF();
      if (!invoiceData) {
        throw new Error('Failed to prepare invoice data');
      }

      const htmlContent = generateInvoiceHTML(invoiceData);
      
      if (Platform.OS === 'web') {
        const { uri } = await Print.printToFileAsync({
          html: htmlContent,
          base64: false,
        });
        
        const subject = encodeURIComponent(`Invoice ${invoice.invoice_number}`);
        const body = encodeURIComponent(
          `Dear ${invoice.client_name},\n\nPlease find attached invoice ${invoice.invoice_number} for ${formatCurrency(invoice.total)}.\n\nDue Date: ${formatDate(invoice.due_date)}\n\nThank you,\nYour Company`
        );
        
        const mailtoUrl = `mailto:${email}?subject=${subject}&body=${body}`;
        window.open(mailtoUrl, '_blank');
      } else {
        const { uri } = await Print.printToFileAsync({
          html: htmlContent,
          base64: false,
        });

        const subject = encodeURIComponent(`Invoice ${invoice.invoice_number}`);
        const body = encodeURIComponent(
          `Dear ${invoice.client_name},\n\nPlease find attached invoice ${invoice.invoice_number} for ${formatCurrency(invoice.total)}.\n\nDue Date: ${formatDate(invoice.due_date)}\n\nThank you,\nYour Company`
        );
        
        const mailtoUrl = `mailto:${email}?subject=${subject}&body=${body}`;
        
        const canOpen = await Linking.canOpenURL(mailtoUrl);
        if (canOpen) {
          await Linking.openURL(mailtoUrl);
        } else {
          Alert.alert('Error', 'No email client available');
        }
      }
    } catch (error) {
      console.error('Email error:', error);
      Alert.alert('Error', 'Failed to prepare invoice for email');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePayment = async () => {
    if (!invoice) return;
    
    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert('Error', 'Please enter a valid payment amount');
      return;
    }
    
    const remaining = invoice.total - (invoice.paid_amount || 0);
    if (amount > remaining) {
      Alert.alert('Error', `Payment amount cannot exceed remaining balance of ${formatCurrency(remaining)}`);
      return;
    }
    
    setUpdating(true);
    try {
      const updatedPaidAmount = (invoice.paid_amount || 0) + amount;
      const newStatus = updatedPaidAmount >= invoice.total ? 'paid' : 'pending';
      
      const updateData = {
        paid_amount: updatedPaidAmount,
        status: newStatus,
        payment_method: paymentMethod,
        paid_date: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      
      const response = await fetch(`${SUPABASE_URL}/rest/v1/invoices?id=eq.${invoice.id}`, {
        method: 'PATCH',
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation',
        },
        body: JSON.stringify(updateData),
      });

      if (response.ok) {
        Alert.alert('Success', 'Payment recorded successfully!');
        setShowPaymentModal(false);
        fetchInvoice();
      } else {
        throw new Error('Payment update failed');
      }
    } catch (error: any) {
      Alert.alert('Error', `Failed to record payment: ${error.message}`);
    } finally {
      setUpdating(false);
    }
  };

  const renderHeader = () => (
    <View style={[styles.header, isSmallScreen && styles.headerSmall, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
      <View style={styles.headerTop}>
        <TouchableOpacity onPress={() => router.back()} style={[styles.backButton, { backgroundColor: `${colors.primary}20` }]}>
          <Icon name="chevron-left" size={20} color={colors.primary} />
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.menuButton, { backgroundColor: `${colors.primary}20` }]}
          onPress={() => setShowActionsModal(true)}
        >
          <Icon name="ellipsis-vertical" size={20} color={colors.primary} />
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

  const renderInvoiceInfoCard = () => {
    if (!invoice) return null;
    
    const isOverdue = isInvoiceOverdue();
    const actualStatus = isOverdue ? 'overdue' : invoice.status;
    const statusColor = getStatusColor(actualStatus);
    const paidAmount = invoice.paid_amount || 0;
    const remaining = invoice.total - paidAmount;
    const paymentStatus = invoice.status === 'paid' ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Unpaid';

    return (
      <View style={[styles.infoCard, isSmallScreen && styles.infoCardSmall, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.invoiceHeader}>
          <View style={styles.invoiceNumberContainer}>
            <Icon name="hashtag" size={16} color={colors.primary} />
            <Text style={[styles.invoiceNumber, isSmallScreen && styles.invoiceNumberSmall, { color: colors.primary }]}>
              {invoice.invoice_number}
            </Text>
          </View>
          
          <View style={[styles.statusBadge, { backgroundColor: statusColor.bg }]}>
            <Icon name={invoice.status === 'paid' ? 'check-circle' : 'clock'} size={12} color={statusColor.color} />
            <Text style={[styles.statusText, { color: statusColor.color }]}>
              {statusColor.text}
            </Text>
            {isOverdue && (
              <Text style={[styles.overdueText, { color: colors.error }]}> • Overdue</Text>
            )}
          </View>
        </View>
        
        <View style={[styles.clientNameContainer, { borderBottomColor: colors.border }]}>
          <Icon name="building" size={16} color={colors.primary} />
          <Text style={[styles.clientName, isSmallScreen && styles.clientNameSmall, { color: colors.text }]}>
            {invoice.client_name}
          </Text>
        </View>
        
        <View style={styles.infoGrid}>
          <View style={styles.infoItem}>
            <Icon name="calendar" size={12} color={colors.textMuted} />
            <Text style={[styles.infoLabel, { color: colors.textMuted }]}>Issued Date</Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>{formatDate(invoice.issue_date)}</Text>
          </View>
          
          <View style={styles.infoItem}>
            <Icon name="clock" size={12} color={colors.textMuted} />
            <Text style={[styles.infoLabel, { color: colors.textMuted }]}>Due Date</Text>
            <Text style={[styles.infoValue, isOverdue && { color: colors.error }, { color: colors.text }]}>
              {formatDate(invoice.due_date)}
            </Text>
            {isOverdue ? (
              <Text style={[styles.dueDaysOverdue, { color: colors.error }]}>Overdue by {Math.abs(getDaysUntilDue())} days</Text>
            ) : invoice.status !== 'paid' && (
              <Text style={[styles.dueDays, { color: colors.warning }]}>Due in {getDaysUntilDue()} days</Text>
            )}
          </View>
        </View>
        
        <View style={[styles.paymentSummary, { borderTopColor: colors.border }]}>
          <View style={styles.paymentRow}>
            <Text style={[styles.paymentLabel, { color: colors.textMuted }]}>Total Amount</Text>
            <Text style={[styles.paymentValue, { color: colors.text }]}>{formatCurrency(invoice.total)}</Text>
          </View>
          
          <View style={styles.paymentRow}>
            <Text style={[styles.paymentLabel, { color: colors.textMuted }]}>Amount Paid</Text>
            <Text style={[styles.paymentValue, { color: colors.success }]}>{formatCurrency(paidAmount)}</Text>
          </View>
          
          <View style={styles.paymentRow}>
            <Text style={[styles.paymentLabel, { color: colors.textMuted }]}>Balance Due</Text>
            <Text style={[styles.paymentValue, { color: remaining > 0 ? colors.error : colors.success }]}>
              {formatCurrency(remaining)}
            </Text>
          </View>
          
          <View style={[styles.paymentStatusBadge, { 
            backgroundColor: paymentStatus === 'Paid' ? `${colors.success}20` : 
                           paymentStatus === 'Partial' ? `${colors.warning}20` : 
                           `${colors.error}20` 
          }]}>
            <Text style={{ 
              color: paymentStatus === 'Paid' ? colors.success : 
                     paymentStatus === 'Partial' ? colors.warning : 
                     colors.error,
              fontSize: 12,
              fontWeight: '600',
            }}>
              {paymentStatus}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  const renderClientInfo = () => {
    if (!invoice) return null;
    
    return (
      <View style={[styles.sectionCard, isSmallScreen && styles.sectionCardSmall, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleContainer}>
            <Icon name="building" size={18} color={colors.primary} />
            <Text style={[styles.sectionTitle, isSmallScreen && styles.sectionTitleSmall, { color: colors.text }]}>
              Client Information
            </Text>
          </View>
        </View>
        
        <View style={styles.clientInfo}>
          <View style={styles.clientRow}>
            <Icon name="user" size={14} color={colors.textMuted} />
            <Text style={[styles.clientLabel, { color: colors.textMuted }]}>Name:</Text>
            <Text style={[styles.clientValue, { color: colors.text }]}>{invoice.client_name}</Text>
          </View>
          
          {invoice.client_company && (
            <View style={styles.clientRow}>
              <Icon name="building" size={14} color={colors.textMuted} />
              <Text style={[styles.clientLabel, { color: colors.textMuted }]}>Company:</Text>
              <Text style={[styles.clientValue, { color: colors.text }]}>{invoice.client_company}</Text>
            </View>
          )}
          
          {invoice.client_email && (
            <View style={styles.clientRow}>
              <Icon name="envelope" size={14} color={colors.textMuted} />
              <Text style={[styles.clientLabel, { color: colors.textMuted }]}>Email:</Text>
              <Text style={[styles.clientValue, { color: colors.text }]}>{invoice.client_email}</Text>
            </View>
          )}
          
          {invoice.client_phone && (
            <View style={styles.clientRow}>
              <Icon name="phone" size={14} color={colors.textMuted} />
              <Text style={[styles.clientLabel, { color: colors.textMuted }]}>Phone:</Text>
              <Text style={[styles.clientValue, { color: colors.text }]}>{invoice.client_phone}</Text>
            </View>
          )}
          
          {invoice.client_address && (
            <View style={styles.clientRow}>
              <Icon name="location-dot" size={14} color={colors.textMuted} />
              <Text style={[styles.clientLabel, { color: colors.textMuted }]}>Address:</Text>
              <Text style={[styles.clientValue, { color: colors.text }]}>{invoice.client_address}</Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  const renderItemsTable = () => {
    if (!invoice) return null;
    
    return (
      <View style={[styles.sectionCard, isSmallScreen && styles.sectionCardSmall, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleContainer}>
            <Icon name="list-check" size={18} color={colors.primary} />
            <Text style={[styles.sectionTitle, isSmallScreen && styles.sectionTitleSmall, { color: colors.text }]}>
              Items
            </Text>
          </View>
        </View>
        
        <View style={[styles.tableHeader, { borderBottomColor: colors.border }]}>
          <View style={[styles.tableCell, { flex: 3 }]}>
            <Text style={[styles.tableHeaderText, { color: colors.primary }]}>Description</Text>
          </View>
          <View style={[styles.tableCell, { width: 60 }]}>
            <Text style={[styles.tableHeaderText, { color: colors.primary }]}>Qty</Text>
          </View>
          <View style={[styles.tableCell, { width: 100 }]}>
            <Text style={[styles.tableHeaderText, { color: colors.primary }]}>Price (KES)</Text>
          </View>
          <View style={[styles.tableCell, { width: 100 }]}>
            <Text style={[styles.tableHeaderText, { color: colors.primary }]}>Total (KES)</Text>
          </View>
        </View>
        
        {invoice.items.map((item, index) => (
          <View key={item.id || index} style={[styles.tableRow, { borderBottomColor: colors.border }]}>
            <View style={[styles.tableCell, { flex: 3 }]}>
              <Text style={[styles.itemDescription, { color: colors.text }]}>{item.description}</Text>
            </View>
            <View style={[styles.tableCell, { width: 60 }]}>
              <Text style={[styles.itemQuantity, { color: colors.text }]}>{item.quantity}</Text>
            </View>
            <View style={[styles.tableCell, { width: 100 }]}>
              <Text style={[styles.itemPrice, { color: colors.text }]}>{item.price.toLocaleString('en-KE', { minimumFractionDigits: 2 })}</Text>
            </View>
            <View style={[styles.tableCell, { width: 100 }]}>
              <Text style={[styles.itemTotal, { color: colors.text }]}>{item.total.toLocaleString('en-KE', { minimumFractionDigits: 2 })}</Text>
            </View>
          </View>
        ))}
        
        <View style={[styles.summarySection, { borderTopColor: colors.border }]}>
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>Subtotal</Text>
            <Text style={[styles.summaryValue, { color: colors.text }]}>{formatCurrency(invoice.subtotal)}</Text>
          </View>
          
          {invoice.tax > 0 && (
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>Tax</Text>
              <Text style={[styles.summaryValue, { color: colors.text }]}>{formatCurrency(invoice.tax)}</Text>
            </View>
          )}
          
          {invoice.discount > 0 && (
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>Discount</Text>
              <Text style={[styles.summaryValue, { color: colors.text }]}>-{formatCurrency(invoice.discount)}</Text>
            </View>
          )}
          
          <View style={[styles.summaryRow, styles.totalRow, { borderTopColor: colors.border }]}>
            <Text style={[styles.totalLabel, { color: colors.text }]}>Total Amount</Text>
            <Text style={[styles.totalValue, { color: colors.success }]}>{formatCurrency(invoice.total)}</Text>
          </View>
        </View>
      </View>
    );
  };

  const renderNotesAndTerms = () => {
    if (!invoice) return null;
    
    return (
      <View style={[styles.sectionCard, isSmallScreen && styles.sectionCardSmall, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleContainer}>
            <Icon name="sticky-note" size={18} color={colors.primary} />
            <Text style={[styles.sectionTitle, isSmallScreen && styles.sectionTitleSmall, { color: colors.text }]}>
              Notes & Terms
            </Text>
          </View>
        </View>
        
        {invoice.notes ? (
          <View style={styles.notesSection}>
            <Text style={[styles.notesLabel, { color: colors.textMuted }]}>Notes:</Text>
            <Text style={[styles.notesText, { color: colors.text }]}>{invoice.notes}</Text>
          </View>
        ) : null}
        
        {invoice.terms && invoice.terms.length > 0 ? (
          <View style={styles.termsSection}>
            <Text style={[styles.termsLabel, { color: colors.textMuted }]}>Terms & Conditions:</Text>
            {invoice.terms.map((term, index) => (
              <View key={index} style={styles.termItem}>
                <Text style={[styles.termBullet, { color: colors.primary }]}>•</Text>
                <Text style={[styles.termText, { color: colors.text }]}>{term}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    );
  };

  const renderActionButtons = () => {
    if (!invoice) return null;
    
    const paidAmount = invoice.paid_amount || 0;
    const remaining = invoice.total - paidAmount;
    
    return (
      <View style={styles.actionButtons}>
        {invoice.status !== 'paid' && (
          <TouchableOpacity 
            style={[styles.payButton, isSmallScreen && styles.payButtonSmall, { backgroundColor: colors.success }]}
            onPress={() => setShowPaymentModal(true)}
          >
            <Icon name="credit-card" size={18} color="#000000" />
            <Text style={styles.payButtonText}>
              {paidAmount > 0 ? `Pay ${formatCurrency(remaining)}` : `Pay ${formatCurrency(invoice.total)}`}
            </Text>
          </TouchableOpacity>
        )}
        
        <TouchableOpacity 
          style={[styles.downloadButton, isSmallScreen && styles.downloadButtonSmall, { backgroundColor: colors.primary }]}
          onPress={handleDownloadPdf}
          disabled={downloadingPdf}
        >
          {downloadingPdf ? (
            <ActivityIndicator size="small" color="#000000" />
          ) : (
            <>
              <Icon name="file-pdf" size={18} color="#000000" />
              <Text style={styles.downloadButtonText}>
                {Platform.OS === 'web' ? 'Download PDF' : 'Generate PDF'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    );
  };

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
            <Text style={[styles.modalTitle, { color: colors.text }]}>Invoice Actions</Text>
            <TouchableOpacity onPress={() => setShowActionsModal(false)}>
              <Icon name="xmark" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
          
          {invoice && (
            <View style={[styles.modalInfo, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalInvoiceNumber, { color: colors.primary }]}>{invoice.invoice_number}</Text>
              <Text style={[styles.modalClient, { color: colors.text }]}>{invoice.client_name}</Text>
              <Text style={[styles.modalAmount, { color: colors.text }]}>{formatCurrency(invoice.total)}</Text>
            </View>
          )}

          <View style={styles.modalActions}>
            {['edit', 'share', 'download', 'share_pdf', 'duplicate', 'mark_paid', 'send_email', 'print'].map((action) => (
              <TouchableOpacity
                key={action}
                style={[styles.modalActionButton, { borderBottomColor: `${colors.textMuted}20` }]}
                onPress={() => handleAction(action)}
                disabled={(action === 'download' || action === 'share_pdf') && downloadingPdf}
              >
                {(action === 'download' || action === 'share_pdf') && downloadingPdf ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Icon 
                    name={
                      action === 'edit' ? 'pen-to-square' :
                      action === 'share' ? 'share' :
                      action === 'download' ? 'download' :
                      action === 'share_pdf' ? 'share-from-square' :
                      action === 'duplicate' ? 'copy' :
                      action === 'mark_paid' ? 'credit-card' :
                      action === 'send_email' ? 'envelope' :
                      'print'
                    } 
                    size={18} 
                    color={colors.primary} 
                  />
                )}
                <Text style={[styles.modalActionText, { color: colors.text }]}>
                  {action === 'mark_paid' ? 'Mark as Paid' :
                   action === 'send_email' ? 'Send via Email' :
                   action === 'share_pdf' ? 'Share as PDF' :
                   action === 'download' ? (downloadingPdf ? 'Generating...' : (Platform.OS === 'web' ? 'Download PDF' : 'Generate PDF')) :
                   action === 'print' ? 'Print Invoice' :
                   action.charAt(0).toUpperCase() + action.slice(1).replace('_', ' ')}
                </Text>
              </TouchableOpacity>
            ))}
            
            <TouchableOpacity
              style={[styles.modalActionButton, styles.deleteActionButton, { borderBottomColor: 'transparent' }]}
              onPress={() => handleAction('delete')}
            >
              <Icon name="trash" size={18} color={colors.error} />
              <Text style={[styles.modalActionText, { color: colors.error }]}>Delete</Text>
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );

  const renderPaymentModal = () => (
    <Modal
      visible={showPaymentModal}
      transparent
      animationType="fade"
      onRequestClose={() => setShowPaymentModal(false)}
    >
      <TouchableOpacity 
        style={styles.modalOverlay}
        activeOpacity={1}
        onPress={() => setShowPaymentModal(false)}
      >
        <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Record Payment</Text>
            <TouchableOpacity onPress={() => setShowPaymentModal(false)}>
              <Icon name="xmark" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
          
          {invoice && (
            <View style={styles.paymentModalContent}>
              <Text style={[styles.paymentInvoiceNumber, { color: colors.primary }]}>{invoice.invoice_number}</Text>
              <Text style={[styles.paymentClient, { color: colors.text }]}>{invoice.client_name}</Text>
              <Text style={[styles.paymentTotal, { color: colors.text }]}>Total: {formatCurrency(invoice.total)}</Text>
              
              <View style={styles.paymentInfo}>
                <Text style={[styles.paymentLabel, { color: colors.textMuted }]}>Payment Amount (KES)</Text>
                <View style={[styles.paymentInputContainer, { backgroundColor: colors.cardSecondary, borderColor: colors.border }]}>
                  <Text style={[styles.currencySymbol, { color: colors.text }]}>KES</Text>
                  <TextInput
                    style={[styles.paymentInput, { color: colors.text }]}
                    value={paymentAmount}
                    onChangeText={setPaymentAmount}
                    keyboardType="numeric"
                    placeholder="0.00"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
                
                <Text style={[styles.paymentMethodLabel, { color: colors.textMuted }]}>Payment Method</Text>
                <View style={styles.paymentMethods}>
                  {['cash', 'mpesa', 'bank_transfer', 'card'].map((method) => (
                    <TouchableOpacity
                      key={method}
                      style={[
                        styles.paymentMethodButton,
                        { backgroundColor: `${colors.textMuted}10`, borderColor: colors.border },
                        paymentMethod === method && [styles.paymentMethodButtonActive, { backgroundColor: `${colors.primary}20`, borderColor: colors.primary }]
                      ]}
                      onPress={() => setPaymentMethod(method)}
                    >
                      <Text style={[
                        styles.paymentMethodText,
                        { color: colors.textMuted },
                        paymentMethod === method && [styles.paymentMethodTextActive, { color: colors.primary }]
                      ]}>
                        {method === 'mpesa' ? 'M-Pesa' : 
                         method === 'bank_transfer' ? 'Bank Transfer' : 
                         method.charAt(0).toUpperCase() + method.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                
                <TouchableOpacity 
                  style={[styles.confirmPaymentButton, updating && styles.disabledButton, { backgroundColor: colors.success }]}
                  onPress={handlePayment}
                  disabled={updating}
                >
                  {updating ? (
                    <ActivityIndicator size="small" color="#000000" />
                  ) : (
                    <>
                      <Icon name="check" size={18} color="#000000" />
                      <Text style={styles.confirmPaymentText}>Confirm Payment</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </TouchableOpacity>
    </Modal>
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
        <View style={[styles.header, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
          <View style={styles.headerTop}>
            <View style={[styles.backButton, { backgroundColor: `${colors.primary}20` }]} />
            <View style={[styles.menuButton, { backgroundColor: `${colors.primary}20` }]} />
          </View>
        </View>
        <ScrollView 
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
        >
          <ShimmerInfoCard />
          <ShimmerSectionCard />
          <ShimmerSectionCard />
          <ShimmerSectionCard />
          <View style={styles.actionButtons}>
            <ShimmerLine width="100%" height={52} borderRadius={12} colors={colors} />
            <ShimmerLine width="100%" height={52} borderRadius={12} colors={colors} />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!invoice) {
    return (
      <SafeAreaView style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
        <Icon name="file-invoice" size={60} color={colors.textMuted} />
        <Text style={[styles.errorText, { color: colors.text }]}>Invoice not found</Text>
        <TouchableOpacity 
          style={[styles.backButtonFull, { backgroundColor: colors.primary }]}
          onPress={() => router.back()}
        >
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      {renderNetworkAlert()}
      {renderHeader()}
      
      <ScrollView 
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {renderInvoiceInfoCard()}
        {renderClientInfo()}
        {renderItemsTable()}
        {renderNotesAndTerms()}
        {renderActionButtons()}
      </ScrollView>
      
      {renderActionsModal()}
      {renderPaymentModal()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 20,
    marginBottom: 20,
  },
  backButtonFull: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 8,
  },
  backButtonText: {
    color: '#000000',
    fontSize: 16,
    fontWeight: '600',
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
    gap: 4,
  },
  offlineBadgeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  headerSmall: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 100,
    gap: 16,
  },
  infoCard: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
  },
  infoCardSmall: {
    padding: 16,
  },
  invoiceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  invoiceNumberContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  invoiceNumber: {
    fontSize: 24,
    fontWeight: '700',
  },
  invoiceNumberSmall: {
    fontSize: 20,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
  },
  overdueText: {
    fontSize: 13,
    fontWeight: '600',
  },
  clientNameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  clientName: {
    fontSize: 18,
    fontWeight: '600',
  },
  clientNameSmall: {
    fontSize: 16,
  },
  infoGrid: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 20,
  },
  infoItem: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 11,
    marginTop: 6,
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  dueDays: {
    fontSize: 11,
    marginTop: 4,
  },
  dueDaysOverdue: {
    fontSize: 11,
    marginTop: 4,
  },
  paymentSummary: {
    gap: 12,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  paymentLabel: {
    fontSize: 14,
  },
  paymentValue: {
    fontSize: 16,
    fontWeight: '600',
  },
  paymentStatusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    marginTop: 4,
  },
  sectionCard: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
  },
  sectionCardSmall: {
    padding: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  sectionTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  sectionTitleSmall: {
    fontSize: 16,
  },
  clientInfo: {
    gap: 12,
  },
  clientRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  clientLabel: {
    fontSize: 14,
    width: 80,
  },
  clientValue: {
    fontSize: 14,
    flex: 1,
    lineHeight: 20,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingBottom: 10,
    borderBottomWidth: 1,
    marginBottom: 10,
  },
  tableCell: {
    justifyContent: 'center',
  },
  tableHeaderText: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  itemDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
  itemQuantity: {
    fontSize: 13,
    textAlign: 'center',
  },
  itemPrice: {
    fontSize: 13,
    textAlign: 'right',
  },
  itemTotal: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'right',
  },
  summarySection: {
    marginTop: 20,
    paddingTop: 20,
    borderTopWidth: 1,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  summaryLabel: {
    fontSize: 14,
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '500',
  },
  totalRow: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  totalValue: {
    fontSize: 20,
    fontWeight: '700',
  },
  notesSection: {
    marginBottom: 20,
  },
  notesLabel: {
    fontSize: 14,
    marginBottom: 8,
  },
  notesText: {
    fontSize: 14,
    lineHeight: 20,
  },
  termsSection: {
    marginTop: 20,
  },
  termsLabel: {
    fontSize: 14,
    marginBottom: 12,
  },
  termItem: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  termBullet: {
    fontSize: 16,
    marginRight: 10,
  },
  termText: {
    fontSize: 13,
    flex: 1,
    lineHeight: 20,
  },
  actionButtons: {
    gap: 12,
    marginBottom: 20,
  },
  payButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 12,
  },
  payButtonSmall: {
    paddingVertical: 14,
  },
  payButtonText: {
    color: '#000000',
    fontSize: 16,
    fontWeight: '700',
  },
  downloadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 12,
  },
  downloadButtonSmall: {
    paddingVertical: 14,
  },
  downloadButtonText: {
    color: '#000000',
    fontSize: 16,
    fontWeight: '700',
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
    borderBottomWidth: 1,
    gap: 8,
  },
  modalInvoiceNumber: {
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
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  deleteActionButton: {
    marginTop: 4,
  },
  modalActionText: {
    fontSize: 16,
  },
  paymentModalContent: {
    padding: 20,
    alignItems: 'center',
  },
  paymentInvoiceNumber: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  paymentClient: {
    fontSize: 14,
    marginBottom: 8,
  },
  paymentTotal: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 20,
  },
  paymentInfo: {
    width: '100%',
  },
  paymentLabel: {
    fontSize: 14,
    marginBottom: 8,
  },
  paymentInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 20,
  },
  currencySymbol: {
    fontSize: 16,
    fontWeight: '600',
    paddingHorizontal: 14,
  },
  paymentInput: {
    flex: 1,
    fontSize: 20,
    paddingVertical: 14,
  },
  paymentMethodLabel: {
    fontSize: 14,
    marginBottom: 12,
  },
  paymentMethods: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 24,
  },
  paymentMethodButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  paymentMethodButtonActive: {},
  paymentMethodText: {
    fontSize: 14,
  },
  paymentMethodTextActive: {
    fontWeight: '600',
  },
  confirmPaymentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 10,
  },
  disabledButton: {
    opacity: 0.7,
  },
  confirmPaymentText: {
    color: '#000000',
    fontSize: 16,
    fontWeight: '700',
  },
});