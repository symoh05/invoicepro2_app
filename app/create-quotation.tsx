import React, { useState, useEffect, useCallback, useRef } from 'react';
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
  TextInput,
  Modal,
  FlatList,
  Animated,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/FontAwesome6';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from './contexts/ThemeContext';

// Supabase configuration
const SUPABASE_URL = 'https://balpwwwsmekiwtznuqnd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_MXWTSjd8S8no2SgVip5RPw_DNhJsk6e';

interface QuotationItem {
  id: string;
  name: string;
  quantity: number;
  unit_price: number;
  total: number;
}

interface Client {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
}

interface Product {
  id: string;
  name: string;
  price: number;
}

export default function CreateQuotationScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  
  // Form state
  const [quotationNumber, setQuotationNumber] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  
  const [issueDate, setIssueDate] = useState(new Date());
  const [validUntil, setValidUntil] = useState(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
  
  const [items, setItems] = useState<QuotationItem[]>([
    { id: '1', name: '', quantity: 1, unit_price: 0, total: 0 }
  ]);
  const [subtotal, setSubtotal] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [total, setTotal] = useState(0);
  const [notes, setNotes] = useState('');
  
  // UI state
  const [loading, setLoading] = useState(false);
  const [showClientSearch, setShowClientSearch] = useState(false);
  const [clients, setClients] = useState<Client[]>([]);
  const [filteredClients, setFilteredClients] = useState<Client[]>([]);
  const [clientSearchQuery, setClientSearchQuery] = useState('');
  const [showProductSearch, setShowProductSearch] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedItemIndex, setSelectedItemIndex] = useState<number | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [createdQuotationId, setCreatedQuotationId] = useState<string | null>(null);
  
  // Calendar modal state
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [calendarMode, setCalendarMode] = useState<'issue' | 'valid' | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date());

  // Network state
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);
  const [networkAlertType, setNetworkAlertType] = useState<'error' | 'success'>('error');
  const networkAlertAnim = useRef(new Animated.Value(0)).current;

  // Generate quotation number
  const generateNewQuotationNumber = () => {
    const year = new Date().getFullYear().toString().slice(-2);
    const month = (new Date().getMonth() + 1).toString().padStart(2, '0');
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    setQuotationNumber(`QT-${year}${month}-${random}`);
  };

  // Reset form when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      resetForm();
    }, [])
  );

  const resetForm = () => {
    generateNewQuotationNumber();
    setClientName('');
    setClientEmail('');
    setClientPhone('');
    setClientAddress('');
    setIssueDate(new Date());
    setValidUntil(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
    setItems([{ id: Date.now().toString(), name: '', quantity: 1, unit_price: 0, total: 0 }]);
    setDiscount(0);
    setNotes('');
  };

  // Generate on mount
  useEffect(() => {
    generateNewQuotationNumber();
    fetchClients();
    fetchProducts();
  }, []);

  // Network monitoring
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
            fetchProducts();
          }, 1000);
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

  // Calculate totals
  useEffect(() => {
    const newSubtotal = items.reduce((sum, item) => sum + item.total, 0);
    setSubtotal(newSubtotal);
    setTotal(newSubtotal - discount);
  }, [items, discount]);

  const fetchClients = async () => {
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      return;
    }

    try {
      const invoicesResponse = await fetch(`${SUPABASE_URL}/rest/v1/invoices?select=client_name,client_email,client_phone,client_address&limit=50`, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
        },
      });

      const quotationsResponse = await fetch(`${SUPABASE_URL}/rest/v1/quotations?select=client_name,client_email,client_phone,client_address&limit=50`, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
        },
      });

      if (invoicesResponse.ok && quotationsResponse.ok) {
        const invoicesData = await invoicesResponse.json();
        const quotationsData = await quotationsResponse.json();
        
        const clientsMap = new Map<string, Client>();
        
        invoicesData.forEach((item: any) => {
          if (item.client_name) {
            const clientKey = `${item.client_name}-${item.client_email || ''}`;
            if (!clientsMap.has(clientKey)) {
              clientsMap.set(clientKey, {
                id: clientKey,
                name: item.client_name,
                email: item.client_email || '',
                phone: item.client_phone || '',
                address: item.client_address || '',
              });
            }
          }
        });

        quotationsData.forEach((item: any) => {
          if (item.client_name) {
            const clientKey = `${item.client_name}-${item.client_email || ''}`;
            if (!clientsMap.has(clientKey)) {
              clientsMap.set(clientKey, {
                id: clientKey,
                name: item.client_name,
                email: item.client_email || '',
                phone: item.client_phone || '',
                address: item.client_address || '',
              });
            }
          }
        });

        const clientsArray = Array.from(clientsMap.values());
        setClients(clientsArray);
        setFilteredClients(clientsArray);
      }
    } catch (error) {
      console.error('Error fetching clients:', error);
    }
  };

  const fetchProducts = async () => {
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      return;
    }

    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/products?select=id,name,price&order=name`, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setProducts(data || []);
      }
    } catch (error) {
      console.error('Error fetching products:', error);
    }
  };

  const formatCurrency = (amount: number) => {
    return `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2 })}`;
  };

  const formatDate = (date: Date) => {
    return date.toLocaleDateString('en-KE', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  // Calendar functions
  const openCalendar = (mode: 'issue' | 'valid') => {
    setCalendarMode(mode);
    setSelectedDate(mode === 'issue' ? issueDate : validUntil);
    setShowCalendarModal(true);
  };

  const handleDateSelect = (date: Date) => {
    if (calendarMode === 'issue') {
      setIssueDate(date);
    } else if (calendarMode === 'valid') {
      setValidUntil(date);
    }
    setShowCalendarModal(false);
  };

  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getMonthDays = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const daysInMonth = getDaysInMonth(year, month);
    const firstDay = new Date(year, month, 1).getDay();
    
    const days = [];
    for (let i = 0; i < firstDay; i++) {
      days.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      days.push(new Date(year, month, day));
    }
    const remainingCells = 42 - days.length;
    for (let i = 0; i < remainingCells; i++) {
      days.push(null);
    }
    return days;
  };

  const isSameDay = (date1: Date, date2: Date) => {
    return date1.getDate() === date2.getDate() &&
           date1.getMonth() === date2.getMonth() &&
           date1.getFullYear() === date2.getFullYear();
  };

  // Client search
  useEffect(() => {
    if (clientSearchQuery.trim() === '') {
      setFilteredClients(clients);
    } else {
      const query = clientSearchQuery.toLowerCase();
      const filtered = clients.filter(client =>
        client.name.toLowerCase().includes(query) ||
        client.email.toLowerCase().includes(query)
      );
      setFilteredClients(filtered);
    }
  }, [clientSearchQuery, clients]);

  // Item management
  const addItem = () => {
    const newItem: QuotationItem = {
      id: Date.now().toString(),
      name: '',
      quantity: 1,
      unit_price: 0,
      total: 0,
    };
    setItems([...items, newItem]);
  };

  const removeItem = (id: string) => {
    if (items.length > 1) {
      setItems(items.filter(item => item.id !== id));
    }
  };

  const updateItem = (id: string, field: keyof QuotationItem, value: string | number) => {
    const updatedItems = items.map(item => {
      if (item.id === id) {
        const updatedItem = { ...item, [field]: value };
        if (field === 'quantity' || field === 'unit_price') {
          updatedItem.total = updatedItem.quantity * updatedItem.unit_price;
        }
        return updatedItem;
      }
      return item;
    });
    setItems(updatedItems);
  };

  // Product selection
  const selectProduct = (product: Product) => {
    if (selectedItemIndex !== null) {
      const updatedItems = [...items];
      updatedItems[selectedItemIndex] = {
        ...updatedItems[selectedItemIndex],
        name: product.name,
        unit_price: product.price,
        total: updatedItems[selectedItemIndex].quantity * product.price,
      };
      setItems(updatedItems);
    }
    setShowProductSearch(false);
    setSelectedItemIndex(null);
  };

  // Client selection
  const selectClient = (client: Client) => {
    setClientName(client.name);
    setClientEmail(client.email);
    setClientPhone(client.phone);
    setClientAddress(client.address);
    setShowClientSearch(false);
    setClientSearchQuery('');
  };

  // Create quotation
  const createQuotation = async () => {
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      return;
    }

    if (!clientName.trim()) {
      Alert.alert('Error', 'Client name is required');
      return;
    }

    const hasInvalidItems = items.some(item => 
      !item.name.trim() || item.quantity <= 0 || item.unit_price < 0
    );
    
    if (hasInvalidItems) {
      Alert.alert('Error', 'Please fill all item fields with valid values');
      return;
    }

    setLoading(true);
    try {
      const quotationData = {
        quotation_number: quotationNumber,
        client_name: clientName,
        client_email: clientEmail,
        client_phone: clientPhone,
        client_address: clientAddress,
        issue_date: issueDate.toISOString().split('T')[0],
        valid_until: validUntil.toISOString().split('T')[0],
        items: items.map(item => ({
          name: item.name,
          quantity: item.quantity,
          unit_price: item.unit_price,
          total: item.total,
        })),
        subtotal: subtotal,
        discount: discount,
        total: total,
        notes: notes,
        status: 'pending',
      };

      const response = await fetch(`${SUPABASE_URL}/rest/v1/quotations`, {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation',
        },
        body: JSON.stringify(quotationData),
      });

      if (response.ok) {
        const createdQuotation = await response.json();
        const quotationId = createdQuotation[0]?.id;
        setCreatedQuotationId(quotationId);
        setShowSuccessModal(true);
      } else {
        throw new Error('Failed to create quotation');
      }
    } catch (error: any) {
      console.error('Error creating quotation:', error);
      Alert.alert('Error', `Failed to create quotation: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const goToQuotationDetail = () => {
    setShowSuccessModal(false);
    if (createdQuotationId) {
      router.push({
        pathname: '/quotation-detail',
        params: { id: createdQuotationId }
      });
    } else {
      router.push('/quotations');
    }
  };

  const renderNetworkAlert = () => {
    if (!showNetworkAlert) return null;

    const isError = networkAlertType === 'error';
    const backgroundColor = isError ? `${colors.error}15` : `${colors.success}15`;
    const borderColor = isError ? `${colors.error}30` : `${colors.success}30`;
    const iconColor = isError ? colors.error : colors.success;
    const iconName = isError ? 'wifi-slash' : 'wifi';
    const title = isError ? 'No Network Connection' : 'Connection Restored';
    const message = isError ? 'Check your internet connection' : 'Back online';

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
    <View style={[styles.header, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
      <View style={styles.headerContent}>
        <TouchableOpacity 
          style={[styles.backButton, { backgroundColor: `${colors.text}10` }]}
          onPress={() => router.back()}
        >
          <Icon name="arrow-left" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
          Create Quotation
        </Text>
        <View style={{ width: 36 }} />
      </View>
    </View>
  );

  const renderClientSection = () => (
    <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.sectionHeader}>
        <Icon name="user" size={16} color={colors.textMuted} />
        <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Client Information</Text>
      </View>
      
      <TouchableOpacity 
        style={[styles.searchButton, { backgroundColor: `${colors.text}10`, borderColor: colors.border }]}
        onPress={() => setShowClientSearch(true)}
      >
        <Icon name="search" size={14} color={colors.textMuted} />
        <Text style={[styles.searchButtonText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
          Search existing clients
        </Text>
      </TouchableOpacity>

      <View style={styles.field}>
        <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Client Name *</Text>
        <TextInput
          style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular' }]}
          value={clientName}
          onChangeText={setClientName}
          placeholder="Enter client name"
          placeholderTextColor={colors.textMuted}
        />
      </View>

      <View style={styles.row}>
        <View style={[styles.field, { flex: 1, marginRight: 8 }]}>
          <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Email</Text>
          <TextInput
            style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular' }]}
            value={clientEmail}
            onChangeText={setClientEmail}
            placeholder="client@example.com"
            placeholderTextColor={colors.textMuted}
            keyboardType="email-address"
          />
        </View>
        
        <View style={[styles.field, { flex: 1 }]}>
          <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Phone</Text>
          <TextInput
            style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular' }]}
            value={clientPhone}
            onChangeText={setClientPhone}
            placeholder="Enter phone number"
            placeholderTextColor={colors.textMuted}
            keyboardType="phone-pad"
          />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Address</Text>
        <TextInput
          style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular', minHeight: 60 }]}
          value={clientAddress}
          onChangeText={setClientAddress}
          placeholder="Enter client address"
          placeholderTextColor={colors.textMuted}
          multiline
          numberOfLines={2}
          textAlignVertical="top"
        />
      </View>
    </View>
  );

  const renderQuotationDetails = () => (
    <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.sectionHeader}>
        <Icon name="file-contract" size={16} color={colors.textMuted} />
        <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Quotation Details</Text>
      </View>
      
      <View style={styles.field}>
        <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Quotation Number</Text>
        <View style={[styles.staticValueContainer, { backgroundColor: `${colors.primary}10`, borderColor: colors.border }]}>
          <Text style={[styles.staticValue, { color: colors.primary, fontFamily: 'Orbitron-Bold' }]}>{quotationNumber}</Text>
        </View>
      </View>

      <View style={styles.row}>
        <TouchableOpacity 
          style={[styles.field, { flex: 1, marginRight: 8 }]}
          onPress={() => openCalendar('issue')}
        >
          <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Issue Date</Text>
          <View style={[styles.dateInput, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Icon name="calendar" size={14} color={colors.textMuted} />
            <Text style={[styles.dateText, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{formatDate(issueDate)}</Text>
          </View>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.field, { flex: 1 }]}
          onPress={() => openCalendar('valid')}
        >
          <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Valid Until</Text>
          <View style={[styles.dateInput, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Icon name="calendar-check" size={14} color={colors.textMuted} />
            <Text style={[styles.dateText, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>{formatDate(validUntil)}</Text>
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderItemsSection = () => (
    <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.sectionHeader}>
        <Icon name="shopping-bag" size={16} color={colors.textMuted} />
        <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Order Items</Text>
        <TouchableOpacity onPress={addItem} style={[styles.addButton, { backgroundColor: `${colors.text}15` }]}>
          <Icon name="plus" size={12} color={colors.text} />
          <Text style={[styles.addButtonText, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>Add</Text>
        </TouchableOpacity>
      </View>
      
      {items.map((item, index) => (
        <View key={item.id} style={[styles.itemCard, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <View style={styles.itemHeader}>
            {items.length > 1 && (
              <TouchableOpacity onPress={() => removeItem(item.id)}>
                <Icon name="trash-alt" size={14} color={colors.error} />
              </TouchableOpacity>
            )}
          </View>
          
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Item Name</Text>
            <TouchableOpacity 
              style={[styles.productSearchButton, { backgroundColor: colors.background, borderColor: colors.border }]}
              onPress={() => {
                setSelectedItemIndex(index);
                setShowProductSearch(true);
              }}
            >
              <TextInput
                style={[styles.productSearchInput, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}
                value={item.name}
                onChangeText={(text) => updateItem(item.id, 'name', text)}
                placeholder="Enter item name or search"
                placeholderTextColor={colors.textMuted}
              />
              <Icon name="search" size={14} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
          
          <View style={styles.row}>
            <View style={[styles.field, { flex: 1, marginRight: 8 }]}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Quantity</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular' }]}
                value={item.quantity.toString()}
                onChangeText={(text) => updateItem(item.id, 'quantity', Number(text) || 0)}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor={colors.textMuted}
              />
            </View>
            
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Unit Price (KES)</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular' }]}
                value={item.unit_price.toString()}
                onChangeText={(text) => updateItem(item.id, 'unit_price', Number(text) || 0)}
                keyboardType="numeric"
                placeholder="0.00"
                placeholderTextColor={colors.textMuted}
              />
            </View>
          </View>
          
          <View style={styles.itemTotal}>
            <Text style={[styles.itemTotalLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Total:</Text>
            <Text style={[styles.itemTotalValue, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
              {formatCurrency(item.quantity * item.unit_price)}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );

  const renderTotalsSection = () => (
    <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.field}>
        <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Discount (KES)</Text>
        <TextInput
          style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular' }]}
          value={discount.toString()}
          onChangeText={(text) => setDiscount(Number(text) || 0)}
          keyboardType="numeric"
          placeholder="0.00"
          placeholderTextColor={colors.textMuted}
        />
      </View>
      
      <View style={styles.summaryRow}>
        <Text style={[styles.summaryLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Subtotal</Text>
        <Text style={[styles.summaryValue, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
          {formatCurrency(subtotal)}
        </Text>
      </View>
      
      {discount > 0 && (
        <View style={styles.summaryRow}>
          <Text style={[styles.summaryLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Discount</Text>
          <Text style={[styles.summaryValue, { color: colors.error, fontFamily: 'Orbitron-Bold' }]}>
            -{formatCurrency(discount)}
          </Text>
        </View>
      )}
      
      <View style={[styles.summaryRow, styles.totalRow]}>
        <Text style={[styles.totalLabel, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Total Amount</Text>
        <Text style={[styles.totalValue, { color: colors.primary, fontFamily: 'Orbitron-Bold' }]}>
          {formatCurrency(total)}
        </Text>
      </View>
    </View>
  );

  const renderNotesSection = () => (
    <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.sectionHeader}>
        <Icon name="note-sticky" size={16} color={colors.textMuted} />
        <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Notes</Text>
      </View>
      
      <TextInput
        style={[styles.notesInput, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular', minHeight: 80 }]}
        value={notes}
        onChangeText={setNotes}
        placeholder="Additional notes..."
        placeholderTextColor={colors.textMuted}
        multiline
        numberOfLines={4}
        textAlignVertical="top"
      />
    </View>
  );

  const renderActions = () => (
    <View style={[styles.actionsContainer, { paddingBottom: insets.bottom + 16, backgroundColor: colors.background, borderTopColor: colors.border }]}>
      <TouchableOpacity 
        style={[styles.actionButton, styles.cancelButton, { backgroundColor: colors.card, borderColor: colors.border }]}
        onPress={() => router.back()}
        disabled={loading}
      >
        <Icon name="times" size={16} color={colors.textMuted} />
        <Text style={[styles.cancelButtonText, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Cancel</Text>
      </TouchableOpacity>
      
      <TouchableOpacity 
        style={[
          styles.actionButton, 
          styles.createButton,
          { backgroundColor: isDark ? '#FFFFFF' : '#1F2937' }
        ]}
        onPress={createQuotation}
        disabled={loading || !isConnected}
      >
        {loading ? (
          <ActivityIndicator size="small" color={isDark ? '#1F2937' : '#FFFFFF'} />
        ) : (
          <>
            <Icon name="check" size={16} color={isDark ? '#1F2937' : '#FFFFFF'} />
            <Text style={[styles.createButtonText, { color: isDark ? '#1F2937' : '#FFFFFF', fontFamily: 'Orbitron-Bold' }]}>
              Create Quotation
            </Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );

  const renderClientSearchModal = () => (
    <Modal
      visible={showClientSearch}
      transparent
      animationType="slide"
      onRequestClose={() => setShowClientSearch(false)}
    >
      <SafeAreaView style={[styles.modalContainer, { backgroundColor: colors.background }]}>
        <View style={[styles.modalHeader, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={() => setShowClientSearch(false)} style={[styles.modalBackButton, { backgroundColor: `${colors.text}10` }]}>
            <Icon name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.modalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Select Client</Text>
          <View style={{ width: 36 }} />
        </View>
        
        <View style={[styles.modalSearchInput, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Icon name="search" size={16} color={colors.textMuted} />
          <TextInput
            style={[styles.modalSearchField, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}
            placeholder="Search clients..."
            placeholderTextColor={colors.textMuted}
            value={clientSearchQuery}
            onChangeText={setClientSearchQuery}
            autoFocus
          />
        </View>
        
        <FlatList
          data={filteredClients}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.modalList}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.clientItem, { borderBottomColor: colors.border }]}
              onPress={() => selectClient(item)}
            >
              <View style={[styles.clientAvatar, { backgroundColor: `${colors.text}15` }]}>
                <Text style={[styles.clientAvatarText, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
                  {item.name.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.clientInfo}>
                <Text style={[styles.clientName, { color: colors.text, fontFamily: 'Orbitron-SemiBold' }]}>{item.name}</Text>
                {item.email && (
                  <Text style={[styles.clientEmail, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{item.email}</Text>
                )}
              </View>
              <Icon name="chevron-right" size={14} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        />
      </SafeAreaView>
    </Modal>
  );

  const renderProductSearchModal = () => (
    <Modal
      visible={showProductSearch}
      transparent
      animationType="slide"
      onRequestClose={() => {
        setShowProductSearch(false);
        setSelectedItemIndex(null);
      }}
    >
      <SafeAreaView style={[styles.modalContainer, { backgroundColor: colors.background }]}>
        <View style={[styles.modalHeader, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={() => {
            setShowProductSearch(false);
            setSelectedItemIndex(null);
          }} style={[styles.modalBackButton, { backgroundColor: `${colors.text}10` }]}>
            <Icon name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.modalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Select Product</Text>
          <View style={{ width: 36 }} />
        </View>
        
        <FlatList
          data={products}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.modalList}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.productItem, { borderBottomColor: colors.border }]}
              onPress={() => selectProduct(item)}
            >
              <View style={[styles.productIcon, { backgroundColor: `${colors.text}15` }]}>
                <Icon name="box" size={18} color={colors.textMuted} />
              </View>
              <View style={styles.productInfo}>
                <Text style={[styles.productName, { color: colors.text, fontFamily: 'Orbitron-SemiBold' }]}>{item.name}</Text>
                <Text style={[styles.productPrice, { color: colors.primary, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(item.price)}</Text>
              </View>
              <Icon name="chevron-right" size={14} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        />
      </SafeAreaView>
    </Modal>
  );

  const renderCalendarModal = () => {
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const dayNames = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    
    const currentDate = selectedDate;
    const currentMonth = currentDate.getMonth();
    const currentYear = currentDate.getFullYear();
    
    const monthDays = getMonthDays(currentDate);
    const weeks = [];
    for (let i = 0; i < monthDays.length; i += 7) {
      weeks.push(monthDays.slice(i, i + 7));
    }
    
    const isSelectedDate = (date: Date | null) => {
      if (!date) return false;
      if (calendarMode === 'issue') return isSameDay(date, issueDate);
      if (calendarMode === 'valid') return isSameDay(date, validUntil);
      return false;
    };

    const isToday = (date: Date | null) => {
      if (!date) return false;
      const today = new Date();
      return isSameDay(date, today);
    };

    return (
      <Modal
        visible={showCalendarModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCalendarModal(false)}
      >
        <TouchableOpacity 
          style={styles.calendarModalOverlay}
          activeOpacity={1}
          onPress={() => setShowCalendarModal(false)}
        >
          <View style={[styles.calendarModalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.calendarHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.calendarTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
                Select {calendarMode === 'issue' ? 'Issue Date' : 'Valid Until'}
              </Text>
              <TouchableOpacity onPress={() => setShowCalendarModal(false)}>
                <Icon name="times" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={[styles.calendarNavigation, { borderBottomColor: colors.border }]}>
              <TouchableOpacity 
                style={[styles.calendarNavButton, { backgroundColor: `${colors.text}10` }]}
                onPress={() => {
                  const newDate = new Date(currentDate);
                  newDate.setMonth(newDate.getMonth() - 1);
                  setSelectedDate(newDate);
                }}
              >
                <Icon name="chevron-left" size={16} color={colors.text} />
              </TouchableOpacity>
              
              <Text style={[styles.calendarMonthYear, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
                {monthNames[currentMonth]} {currentYear}
              </Text>
              
              <TouchableOpacity 
                style={[styles.calendarNavButton, { backgroundColor: `${colors.text}10` }]}
                onPress={() => {
                  const newDate = new Date(currentDate);
                  newDate.setMonth(newDate.getMonth() + 1);
                  setSelectedDate(newDate);
                }}
              >
                <Icon name="chevron-right" size={16} color={colors.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.calendarDaysHeader}>
              {dayNames.map(day => (
                <View key={day} style={styles.calendarDayHeader}>
                  <Text style={[styles.calendarDayHeaderText, { color: colors.primary, fontFamily: 'Orbitron-Medium' }]}>{day}</Text>
                </View>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {weeks.map((week, weekIndex) => (
                <View key={weekIndex} style={styles.calendarWeek}>
                  {week.map((date, dayIndex) => (
                    <TouchableOpacity
                      key={dayIndex}
                      style={[
                        styles.calendarDay,
                        date && isSelectedDate(date) && [styles.calendarDaySelected, { backgroundColor: colors.primary }],
                        date && isToday(date) && [styles.calendarDayToday, { borderColor: colors.primary }],
                      ]}
                      onPress={() => date && handleDateSelect(date)}
                      disabled={!date}
                    >
                      <Text style={[
                        styles.calendarDayText,
                        { color: colors.text, fontFamily: 'Orbitron-Regular' },
                        date && isSelectedDate(date) && [styles.calendarDayTextSelected, { color: isDark ? '#000000' : '#FFFFFF' }],
                      ]}>
                        {date ? date.getDate() : ''}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ))}
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    );
  };

  const renderSuccessModal = () => (
    <Modal
      visible={showSuccessModal}
      transparent
      animationType="fade"
      onRequestClose={() => setShowSuccessModal(false)}
    >
      <View style={styles.successModalOverlay}>
        <View style={[styles.successModalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.successIconContainer, { backgroundColor: `${colors.success}15` }]}>
            <Icon name="check-circle" size={50} color={colors.success} />
          </View>
          <Text style={[styles.successTitle, { color: colors.success, fontFamily: 'Orbitron-Bold' }]}>Quotation Created!</Text>
          <Text style={[styles.successMessage, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
            Your quotation has been created successfully.
          </Text>
          <TouchableOpacity 
            style={[styles.successButton, { backgroundColor: isDark ? '#FFFFFF' : '#1F2937' }]}
            onPress={goToQuotationDetail}
          >
            <Text style={[styles.successButtonText, { color: isDark ? '#1F2937' : '#FFFFFF', fontFamily: 'Orbitron-Bold' }]}>View Quotation</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      
      {renderNetworkAlert()}
      {renderHeader()}
      
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoidingView}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
      >
        <ScrollView 
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: 80 + insets.bottom }]}
          keyboardShouldPersistTaps="handled"
        >
          {renderClientSection()}
          {renderQuotationDetails()}
          {renderItemsSection()}
          {renderTotalsSection()}
          {renderNotesSection()}
        </ScrollView>
      </KeyboardAvoidingView>
      
      {renderActions()}
      {renderCalendarModal()}
      {renderClientSearchModal()}
      {renderProductSearchModal()}
      {renderSuccessModal()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  keyboardAvoidingView: {
    flex: 1,
  },
  // Network Alert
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
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  // Sections
  section: {
    borderRadius: 7,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  // Form Elements
  field: {
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 12,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: 7,
    padding: 10,
    fontSize: 13,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  staticValueContainer: {
    borderWidth: 1,
    borderRadius: 7,
    padding: 10,
  },
  staticValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  dateInput: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 7,
    padding: 10,
  },
  dateText: {
    fontSize: 13,
    flex: 1,
  },
  // Search Buttons
  searchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 7,
    padding: 12,
    marginBottom: 14,
  },
  searchButtonText: {
    fontSize: 13,
  },
  // Items
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  addButtonText: {
    fontSize: 11,
    fontWeight: '600',
  },
  itemCard: {
    borderRadius: 7,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginBottom: 12,
  },
  productSearchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  productSearchInput: {
    flex: 1,
    fontSize: 13,
    padding: 0,
  },
  itemTotal: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 0.5,
  },
  itemTotalLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  itemTotalValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  // Summary
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  summaryLabel: {
    fontSize: 12,
  },
  summaryValue: {
    fontSize: 12,
    fontWeight: '600',
  },
  totalRow: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 0.5,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  totalValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  notesInput: {
    borderWidth: 1,
    borderRadius: 7,
    padding: 12,
    fontSize: 13,
  },
  // Actions
  actionsContainer: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 7,
  },
  cancelButton: {
    borderWidth: 1,
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: '500',
  },
  createButton: {
    borderWidth: 0,
  },
  createButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  // Calendar Modal
  calendarModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  calendarModalContent: {
    borderRadius: 12,
    width: '100%',
    maxWidth: 350,
    borderWidth: 1,
    overflow: 'hidden',
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
  },
  calendarTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  calendarNavigation: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  calendarNavButton: {
    width: 36,
    height: 36,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  calendarMonthYear: {
    fontSize: 16,
    fontWeight: '600',
  },
  calendarDaysHeader: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  calendarDayHeader: {
    flex: 1,
    alignItems: 'center',
  },
  calendarDayHeaderText: {
    fontSize: 11,
    fontWeight: '600',
  },
  calendarGrid: {
    padding: 10,
  },
  calendarWeek: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  calendarDay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarDaySelected: {
    borderRadius: 7,
  },
  calendarDayToday: {
    borderWidth: 1,
    borderRadius: 7,
  },
  calendarDayText: {
    fontSize: 14,
  },
  calendarDayTextSelected: {
    fontWeight: '700',
  },
  // Success Modal
  successModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  successModalContent: {
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    width: '100%',
    maxWidth: 340,
  },
  successIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  successTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 12,
  },
  successMessage: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  successButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 7,
    width: '100%',
    alignItems: 'center',
  },
  successButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  // Modals
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  modalBackButton: {
    width: 36,
    height: 36,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  modalSearchInput: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 7,
    borderWidth: 1,
  },
  modalSearchField: {
    flex: 1,
    fontSize: 14,
  },
  modalList: {
    paddingHorizontal: 16,
  },
  clientItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 0.5,
  },
  clientAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  clientAvatarText: {
    fontSize: 18,
    fontWeight: '700',
  },
  clientInfo: {
    flex: 1,
  },
  clientName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
  },
  clientEmail: {
    fontSize: 12,
  },
  productItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 0.5,
  },
  productIcon: {
    width: 44,
    height: 44,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
  },
  productPrice: {
    fontSize: 12,
    fontWeight: '600',
  },
});