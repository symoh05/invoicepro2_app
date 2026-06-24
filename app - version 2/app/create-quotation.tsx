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
  description: string;
  quantity: number;
  price: number;
  total: number;
}

interface Client {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  address: string;
}

interface Product {
  id: string;
  name: string;
  description: string;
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
  const [clientCompany, setClientCompany] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  
  const [issueDate, setIssueDate] = useState(new Date());
  const [validUntil, setValidUntil] = useState(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
  
  const [items, setItems] = useState<QuotationItem[]>([
    { id: '1', description: '', quantity: 1, price: 0, total: 0 }
  ]);
  const [subtotal, setSubtotal] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [total, setTotal] = useState(0);
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  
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
    const prefix = 'QT';
    const year = new Date().getFullYear().toString().slice(-2);
    const month = (new Date().getMonth() + 1).toString().padStart(2, '0');
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    setQuotationNumber(`${prefix}-${year}${month}-${random}`);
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
    setClientCompany('');
    setClientAddress('');
    setIssueDate(new Date());
    setValidUntil(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
    setItems([{ id: Date.now().toString(), description: '', quantity: 1, price: 0, total: 0 }]);
    setDiscount(0);
    setNotes('');
    setTerms('');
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

      const quotationsResponse = await fetch(`${SUPABASE_URL}/rest/v1/quotations?select=client_name,client_email,client_phone,client_company,client_address&limit=50`, {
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
                company: '',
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
                company: item.client_company || '',
                address: item.client_address || '',
              });
            } else {
              const client = clientsMap.get(clientKey)!;
              if (item.client_company && !client.company) {
                client.company = item.client_company;
              }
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
      const response = await fetch(`${SUPABASE_URL}/rest/v1/products?select=id,name,description,price&order=name`, {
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
    // Add empty cells to complete 42 cells (6 rows x 7 days)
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
        client.email.toLowerCase().includes(query) ||
        client.company.toLowerCase().includes(query)
      );
      setFilteredClients(filtered);
    }
  }, [clientSearchQuery, clients]);

  // Item management
  const addItem = () => {
    const newItem: QuotationItem = {
      id: Date.now().toString(),
      description: '',
      quantity: 1,
      price: 0,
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
        if (field === 'quantity' || field === 'price') {
          updatedItem.total = updatedItem.quantity * updatedItem.price;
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
        description: product.name,
        price: product.price,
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
    setClientCompany(client.company);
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
      !item.description.trim() || item.quantity <= 0 || item.price < 0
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
        client_company: clientCompany,
        client_address: clientAddress,
        issue_date: issueDate.toISOString().split('T')[0],
        valid_until: validUntil.toISOString().split('T')[0],
        items: items.map(item => ({
          description: item.description,
          quantity: item.quantity,
          price: item.price,
          total: item.total,
        })),
        subtotal: subtotal,
        discount: discount,
        total: total,
        notes: notes,
        terms: terms.split('\n').filter(t => t.trim()),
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
    const backgroundColor = isError ? `${colors.error}20` : `${colors.success}20`;
    const borderColor = isError ? `${colors.error}40` : `${colors.success}40`;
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
              <Text style={[styles.calendarTitle, { color: colors.text }]}>
                Select {calendarMode === 'issue' ? 'Issue Date' : 'Valid Until'}
              </Text>
              <TouchableOpacity onPress={() => setShowCalendarModal(false)}>
                <Icon name="times" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={[styles.calendarNavigation, { borderBottomColor: colors.border }]}>
              <TouchableOpacity 
                style={[styles.calendarNavButton, { backgroundColor: `${colors.primary}20` }]}
                onPress={() => {
                  const newDate = new Date(currentDate);
                  newDate.setMonth(newDate.getMonth() - 1);
                  setSelectedDate(newDate);
                }}
              >
                <Icon name="chevron-left" size={16} color={colors.primary} />
              </TouchableOpacity>
              
              <Text style={[styles.calendarMonthYear, { color: colors.text }]}>
                {monthNames[currentMonth]} {currentYear}
              </Text>
              
              <TouchableOpacity 
                style={[styles.calendarNavButton, { backgroundColor: `${colors.primary}20` }]}
                onPress={() => {
                  const newDate = new Date(currentDate);
                  newDate.setMonth(newDate.getMonth() + 1);
                  setSelectedDate(newDate);
                }}
              >
                <Icon name="chevron-right" size={16} color={colors.primary} />
              </TouchableOpacity>
            </View>

            <View style={styles.calendarDaysHeader}>
              {dayNames.map(day => (
                <View key={day} style={styles.calendarDayHeader}>
                  <Text style={[styles.calendarDayHeaderText, { color: colors.primary }]}>{day}</Text>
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
                        styles.calendarDayItem,
                        date && isSelectedDate(date) && [styles.calendarDaySelected, { backgroundColor: colors.primary }],
                        date && isToday(date) && [styles.calendarDayToday, { borderColor: colors.primary }],
                      ]}
                      onPress={() => date && handleDateSelect(date)}
                      disabled={!date}
                    >
                      <Text style={[
                        styles.calendarDayText,
                        { color: colors.text },
                        date && isSelectedDate(date) && [styles.calendarDayTextSelected, { color: '#000000' }],
                        date && isToday(date) && [styles.calendarDayTextToday, { color: colors.primary }],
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
          <View style={styles.successIconContainer}>
            <Icon name="check-circle" size={60} color={colors.success} />
          </View>
          
          <Text style={[styles.successTitle, { color: colors.success }]}>Quotation Created!</Text>
          <Text style={[styles.successMessage, { color: colors.text }]}>
            Your quotation has been created successfully.
          </Text>
          
          <TouchableOpacity 
            style={[styles.successButton, { backgroundColor: colors.primary }]}
            onPress={goToQuotationDetail}
          >
            <Text style={styles.successButtonText}>View Quotation</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.successSecondaryButton}
            onPress={() => {
              setShowSuccessModal(false);
              router.push('/quotations');
            }}
          >
            <Text style={[styles.successSecondaryText, { color: colors.primary }]}>Go to Quotations</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );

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
          <Text style={[styles.headerTitle, isSmallScreen && styles.headerTitleSmall, { color: colors.text }]}>Create Quotation</Text>
          {!isConnected && (
            <View style={[styles.offlineBadge, { backgroundColor: `${colors.error}20` }]}>
              <Icon name="wifi-slash" size={10} color={colors.error} />
              <Text style={[styles.offlineBadgeText, { color: colors.error }]}>Offline</Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );

  const renderClientSection = () => (
    <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.sectionHeader}>
        <Icon name="user" size={20} color={colors.primary} />
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Client Information</Text>
      </View>
      
      <View style={styles.clientSearchContainer}>
        <TouchableOpacity 
          style={[
            styles.clientSearchButton,
            { backgroundColor: `${colors.primary}20` },
            !isConnected && [styles.clientSearchButtonDisabled, { backgroundColor: `${colors.textMuted}20` }]
          ]}
          onPress={() => {
            if (!isConnected) {
              showNetworkMessage('error');
              return;
            }
            setShowClientSearch(true);
          }}
          disabled={!isConnected}
        >
          <Icon 
            name="search" 
            size={16} 
            color={isConnected ? colors.primary : colors.textMuted} 
          />
          <Text style={[
            styles.clientSearchText,
            { color: isConnected ? colors.primary : colors.textMuted }
          ]}>
            {isConnected ? 'Search existing clients' : 'Offline - enter manually'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.formGroup}>
        <Text style={[styles.label, { color: colors.textMuted }]}>Full Name *</Text>
        <View style={[styles.inputContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <Icon name="user" size={16} color={colors.primary} style={styles.inputIcon} />
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder="John Doe"
            placeholderTextColor={colors.textMuted}
            value={clientName}
            onChangeText={setClientName}
          />
        </View>
      </View>

      <View style={styles.formRow}>
        <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Email</Text>
          <View style={[styles.inputContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Icon name="envelope" size={16} color={colors.primary} style={styles.inputIcon} />
            <TextInput
              style={[styles.input, { color: colors.text }]}
              placeholder="john@company.com"
              placeholderTextColor={colors.textMuted}
              value={clientEmail}
              onChangeText={setClientEmail}
              keyboardType="email-address"
            />
          </View>
        </View>
        
        <View style={[styles.formGroup, { flex: 1, marginLeft: 8 }]}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Phone</Text>
          <View style={[styles.inputContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Icon name="phone" size={16} color={colors.primary} style={styles.inputIcon} />
            <TextInput
              style={[styles.input, { color: colors.text }]}
              placeholder="0712345678"
              placeholderTextColor={colors.textMuted}
              value={clientPhone}
              onChangeText={setClientPhone}
              keyboardType="phone-pad"
            />
          </View>
        </View>
      </View>

      <View style={styles.formGroup}>
        <Text style={[styles.label, { color: colors.textMuted }]}>Company</Text>
        <View style={[styles.inputContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <Icon name="building" size={16} color={colors.primary} style={styles.inputIcon} />
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder="Company Ltd"
            placeholderTextColor={colors.textMuted}
            value={clientCompany}
            onChangeText={setClientCompany}
          />
        </View>
      </View>

      <View style={styles.formGroup}>
        <Text style={[styles.label, { color: colors.textMuted }]}>Address</Text>
        <View style={[styles.inputContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <Icon name="location-dot" size={16} color={colors.primary} style={styles.inputIcon} />
          <TextInput
            style={[styles.input, styles.textarea, { color: colors.text }]}
            placeholder="123 Street, City, Country"
            placeholderTextColor={colors.textMuted}
            value={clientAddress}
            onChangeText={setClientAddress}
            multiline
          />
        </View>
      </View>
    </View>
  );

  const renderQuotationDetails = () => (
    <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.sectionHeader}>
        <Icon name="file-contract" size={20} color={colors.primary} />
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Quotation Details</Text>
      </View>
      
      <View style={styles.formGroup}>
        <Text style={[styles.label, { color: colors.textMuted }]}>Quotation Number</Text>
        <View style={[styles.inputContainer, { backgroundColor: `${colors.primary}10`, borderColor: colors.border }]}>
          <Icon name="hashtag" size={16} color={colors.primary} style={styles.inputIcon} />
          <Text style={[styles.quotationNumberText, { color: colors.primary }]}>{quotationNumber}</Text>
        </View>
      </View>

      <View style={styles.formRow}>
        <TouchableOpacity 
          style={[styles.formGroup, { flex: 1, marginRight: 8 }]}
          onPress={() => openCalendar('issue')}
        >
          <Text style={[styles.label, { color: colors.textMuted }]}>Issue Date</Text>
          <View style={[styles.inputContainer, styles.dateInput, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Icon name="calendar" size={16} color={colors.primary} style={styles.inputIcon} />
            <Text style={[styles.dateText, { color: colors.text }]}>{formatDate(issueDate)}</Text>
            <Icon name="chevron-down" size={14} color={colors.textMuted} style={{ marginLeft: 8 }} />
          </View>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.formGroup, { flex: 1, marginLeft: 8 }]}
          onPress={() => openCalendar('valid')}
        >
          <Text style={[styles.label, { color: colors.textMuted }]}>Valid Until</Text>
          <View style={[styles.inputContainer, styles.dateInput, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Icon name="calendar-check" size={16} color={colors.primary} style={styles.inputIcon} />
            <Text style={[styles.dateText, { color: colors.text }]}>{formatDate(validUntil)}</Text>
            <Icon name="chevron-down" size={14} color={colors.textMuted} style={{ marginLeft: 8 }} />
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderItemsSection = () => (
    <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.sectionHeader, { marginBottom: 16 }]}>
        <Icon name="list-check" size={20} color={colors.primary} />
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Items</Text>
        <TouchableOpacity 
          style={[styles.addItemButton, { backgroundColor: `${colors.primary}20` }]}
          onPress={addItem}
        >
          <Icon name="plus" size={16} color={colors.primary} />
          <Text style={[styles.addItemText, { color: colors.primary }]}>Add Item</Text>
        </TouchableOpacity>
      </View>
      
      <View style={styles.itemsHeader}>
        <Text style={[styles.itemHeaderText, { flex: 3, color: colors.textMuted }]}>Description</Text>
        <Text style={[styles.itemHeaderText, { flex: 1, color: colors.textMuted }]}>Qty</Text>
        <Text style={[styles.itemHeaderText, { flex: 2, color: colors.textMuted }]}>Price</Text>
        <Text style={[styles.itemHeaderText, { flex: 2, color: colors.textMuted }]}>Total</Text>
        <View style={{ width: 40 }} />
      </View>
      
      {items.map((item, index) => (
        <View key={item.id} style={styles.itemRow}>
          <TouchableOpacity 
            style={[
              styles.itemInputContainer, 
              { flex: 3, marginRight: 8, backgroundColor: colors.background, borderColor: colors.border },
              !isConnected && [styles.itemInputContainerDisabled, { backgroundColor: `${colors.textMuted}10` }]
            ]}
            onPress={() => {
              if (!isConnected) {
                showNetworkMessage('error');
                return;
              }
              setSelectedItemIndex(index);
              setShowProductSearch(true);
            }}
            disabled={!isConnected}
          >
            <TextInput
              style={[styles.itemInput, { color: colors.text }]}
              placeholder="Item description"
              placeholderTextColor={colors.textMuted}
              value={item.description}
              onChangeText={(text) => updateItem(item.id, 'description', text)}
            />
            <Icon name="search" size={14} color={isConnected ? colors.primary : colors.textMuted} />
          </TouchableOpacity>
          
          <TextInput
            style={[styles.itemInput, { flex: 1, marginRight: 8, textAlign: 'center', backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
            placeholder="1"
            placeholderTextColor={colors.textMuted}
            value={item.quantity.toString()}
            onChangeText={(text) => updateItem(item.id, 'quantity', parseInt(text) || 0)}
            keyboardType="numeric"
          />
          
          <TextInput
            style={[styles.itemInput, { flex: 2, marginRight: 8, textAlign: 'right', backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
            placeholder="0.00"
            placeholderTextColor={colors.textMuted}
            value={item.price.toString()}
            onChangeText={(text) => updateItem(item.id, 'price', parseFloat(text) || 0)}
            keyboardType="numeric"
          />
          
          <View style={[styles.totalContainer, { flex: 2, marginRight: 8 }]}>
            <Text style={[styles.totalText, { color: colors.text }]}>{formatCurrency(item.total)}</Text>
          </View>
          
          {items.length > 1 && (
            <TouchableOpacity 
              style={[styles.removeItemButton, { backgroundColor: `${colors.error}20` }]}
              onPress={() => removeItem(item.id)}
            >
              <Icon name="trash" size={16} color={colors.error} />
            </TouchableOpacity>
          )}
        </View>
      ))}
    </View>
  );

  const renderTotalsSection = () => (
    <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.sectionHeader}>
        <Icon name="calculator" size={20} color={colors.primary} />
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Totals</Text>
      </View>
      
      <View style={styles.totalsRow}>
        <Text style={[styles.totalLabel, { color: colors.textMuted }]}>Subtotal</Text>
        <Text style={[styles.totalValue, { color: colors.text }]}>{formatCurrency(subtotal)}</Text>
      </View>
      
      <View style={styles.totalsRow}>
        <View style={styles.discountContainer}>
          <Icon name="tag" size={16} color={colors.warning} style={{ marginRight: 8 }} />
          <Text style={[styles.totalLabel, { color: colors.textMuted }]}>Discount</Text>
        </View>
        <View style={[styles.discountInputContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <Text style={[styles.currencySymbol, { color: colors.warning }]}>KES</Text>
          <TextInput
            style={[styles.discountInput, { color: colors.text }]}
            placeholder="0.00"
            placeholderTextColor={colors.textMuted}
            value={discount.toString()}
            onChangeText={(text) => setDiscount(parseFloat(text) || 0)}
            keyboardType="numeric"
          />
        </View>
      </View>
      
      <View style={[styles.totalsRow, styles.grandTotalRow, { backgroundColor: `${colors.primary}10` }]}>
        <Text style={[styles.grandTotalLabel, { color: colors.text }]}>Grand Total</Text>
        <Text style={[styles.grandTotalValue, { color: colors.primary }]}>{formatCurrency(total)}</Text>
      </View>
    </View>
  );

  const renderNotesSection = () => (
    <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.sectionHeader}>
        <Icon name="note-sticky" size={20} color={colors.primary} />
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Notes</Text>
      </View>
      
      <View style={[styles.inputContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
        <Icon name="pen-to-square" size={16} color={colors.primary} style={styles.inputIcon} />
        <TextInput
          style={[styles.input, styles.textarea, { color: colors.text }]}
          placeholder="Add any additional notes or terms..."
          placeholderTextColor={colors.textMuted}
          value={notes}
          onChangeText={setNotes}
          multiline
        />
      </View>
      
      <View style={[styles.inputContainer, { marginTop: 16, backgroundColor: colors.background, borderColor: colors.border }]}>
        <Icon name="file-contract" size={16} color={colors.primary} style={styles.inputIcon} />
        <TextInput
          style={[styles.input, styles.textarea, { color: colors.text }]}
          placeholder="Terms and conditions (one per line)"
          placeholderTextColor={colors.textMuted}
          value={terms}
          onChangeText={setTerms}
          multiline
        />
      </View>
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
          <TouchableOpacity onPress={() => setShowClientSearch(false)} style={[styles.modalBackButton, { backgroundColor: `${colors.primary}20` }]}>
            <Icon name="arrow-left" size={20} color={colors.primary} />
          </TouchableOpacity>
          <Text style={[styles.modalTitle, { color: colors.text }]}>Select Client</Text>
          <View style={{ width: 40 }} />
        </View>
        
        <View style={[styles.searchInputContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Icon name="search" size={16} color={colors.textMuted} style={styles.searchIcon} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search clients..."
            placeholderTextColor={colors.textMuted}
            value={clientSearchQuery}
            onChangeText={setClientSearchQuery}
            autoFocus
          />
        </View>
        
        {filteredClients.length > 0 ? (
          <FlatList
            data={filteredClients}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.clientItem, { borderBottomColor: `${colors.textMuted}20` }]}
                onPress={() => selectClient(item)}
              >
                <View style={[styles.clientAvatar, { backgroundColor: `${colors.primary}20` }]}>
                  <Text style={[styles.clientAvatarText, { color: colors.primary }]}>
                    {item.name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.clientInfo}>
                  <Text style={[styles.clientItemName, { color: colors.text }]}>{item.name}</Text>
                  {item.company && (
                    <Text style={[styles.clientItemCompany, { color: colors.textMuted }]}>{item.company}</Text>
                  )}
                  {item.email && (
                    <Text style={[styles.clientItemEmail, { color: colors.textMuted }]}>{item.email}</Text>
                  )}
                </View>
                <Icon name="chevron-right" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            )}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.clientsList}
            showsVerticalScrollIndicator={false}
          />
        ) : (
          <View style={styles.noResults}>
            <Icon name="users" size={50} color={colors.textMuted} />
            <Text style={[styles.noResultsText, { color: colors.text }]}>No clients found</Text>
            <Text style={[styles.noResultsSubtext, { color: colors.textMuted }]}>
              {clientSearchQuery ? 'Try a different search' : 'Create an invoice to add clients'}
            </Text>
          </View>
        )}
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
          }} style={[styles.modalBackButton, { backgroundColor: `${colors.primary}20` }]}>
            <Icon name="arrow-left" size={20} color={colors.primary} />
          </TouchableOpacity>
          <Text style={[styles.modalTitle, { color: colors.text }]}>Select Product</Text>
          <View style={{ width: 40 }} />
        </View>
        
        {products.length > 0 ? (
          <FlatList
            data={products}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.productItem, { borderBottomColor: `${colors.textMuted}20` }]}
                onPress={() => selectProduct(item)}
              >
                <View style={[styles.productIcon, { backgroundColor: `${colors.primary}20` }]}>
                  <Icon name="box" size={20} color={colors.primary} />
                </View>
                <View style={styles.productInfo}>
                  <Text style={[styles.productName, { color: colors.text }]}>{item.name}</Text>
                  {item.description && (
                    <Text style={[styles.productDescription, { color: colors.textMuted }]}>{item.description}</Text>
                  )}
                </View>
                <View style={[styles.productPriceContainer, { backgroundColor: `${colors.primary}20` }]}>
                  <Text style={[styles.productPrice, { color: colors.primary }]}>{formatCurrency(item.price)}</Text>
                </View>
              </TouchableOpacity>
            )}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.productsList}
            showsVerticalScrollIndicator={false}
          />
        ) : (
          <View style={styles.noResults}>
            <Icon name="box" size={50} color={colors.textMuted} />
            <Text style={[styles.noResultsText, { color: colors.text }]}>No products found</Text>
            <Text style={[styles.noResultsSubtext, { color: colors.textMuted }]}>
              {isConnected ? 'Add products in the products section' : 'Offline - no products available'}
            </Text>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );

  const renderActions = () => (
    <View style={[styles.actionsContainer, { paddingBottom: insets.bottom + 16, backgroundColor: colors.background, borderTopColor: colors.border }]}>
      <TouchableOpacity 
        style={[styles.actionButton, styles.cancelButton, { backgroundColor: colors.cardSecondary, borderColor: colors.border }]}
        onPress={() => router.back()}
        disabled={loading}
      >
        <Icon name="times" size={18} color={colors.textMuted} />
        <Text style={[styles.cancelButtonText, { color: colors.textMuted }]}>Cancel</Text>
      </TouchableOpacity>
      
      <TouchableOpacity 
        style={[
          styles.actionButton, 
          styles.sendButton,
          { backgroundColor: colors.primary },
          !isConnected && [styles.sendButtonDisabled, { backgroundColor: colors.textMuted }]
        ]}
        onPress={createQuotation}
        disabled={loading || !isConnected}
      >
        {loading ? (
          <ActivityIndicator size="small" color="#000000" />
        ) : (
          <>
            <Icon name="check" size={18} color={isConnected ? "#000000" : colors.textMuted} />
            <Text style={[
              styles.sendButtonText,
              { color: isConnected ? "#000000" : colors.textMuted }
            ]}>
              {isConnected ? 'Create Quotation' : 'Offline'}
            </Text>
          </>
        )}
      </TouchableOpacity>
    </View>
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
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  section: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 20,
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  formGroup: {
    marginBottom: 16,
  },
  formRow: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 12,
  },
  textarea: {
    minHeight: 80,
    textAlignVertical: 'top',
    paddingTop: 12,
  },
  quotationNumberText: {
    fontSize: 14,
    fontWeight: '600',
    paddingVertical: 12,
  },
  dateInput: {
    paddingVertical: 12,
  },
  dateText: {
    fontSize: 14,
    flex: 1,
  },
  clientSearchContainer: {
    marginBottom: 20,
  },
  clientSearchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
  },
  clientSearchButtonDisabled: {
    opacity: 0.7,
  },
  clientSearchText: {
    fontSize: 14,
    fontWeight: '500',
  },
  addItemButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginLeft: 'auto',
  },
  addItemText: {
    fontSize: 14,
    fontWeight: '500',
  },
  itemsHeader: {
    flexDirection: 'row',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(36, 38, 43, 0.3)',
    marginBottom: 12,
  },
  itemHeaderText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  itemInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 8,
  },
  itemInputContainerDisabled: {
    opacity: 0.7,
  },
  itemInput: {
    fontSize: 14,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 8,
  },
  totalContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  totalText: {
    fontSize: 14,
    fontWeight: '600',
  },
  removeItemButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  totalsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(36, 38, 43, 0.3)',
  },
  grandTotalRow: {
    borderBottomWidth: 0,
    marginTop: 8,
    paddingVertical: 16,
    borderRadius: 8,
    paddingHorizontal: 12,
  },
  totalLabel: {
    fontSize: 16,
  },
  totalValue: {
    fontSize: 16,
    fontWeight: '600',
  },
  discountContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  discountInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 8,
  },
  currencySymbol: {
    fontSize: 14,
    fontWeight: '600',
    marginRight: 4,
  },
  discountInput: {
    fontSize: 16,
    fontWeight: '600',
    paddingVertical: 4,
    minWidth: 60,
    textAlign: 'right',
  },
  grandTotalLabel: {
    fontSize: 18,
    fontWeight: '700',
  },
  grandTotalValue: {
    fontSize: 20,
    fontWeight: '700',
  },
  actionsContainer: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 16,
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
    paddingVertical: 16,
    borderRadius: 8,
  },
  cancelButton: {
    borderWidth: 1,
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  sendButton: {},
  sendButtonDisabled: {
    opacity: 0.7,
  },
  sendButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  calendarModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  calendarModalContent: {
    borderRadius: 16,
    width: '100%',
    maxWidth: 400,
    borderWidth: 1,
    overflow: 'hidden',
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
  },
  calendarTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  calendarNavigation: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  calendarNavButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  calendarMonthYear: {
    fontSize: 18,
    fontWeight: '600',
  },
  calendarDaysHeader: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  calendarDayHeader: {
    flex: 1,
    alignItems: 'center',
  },
  calendarDayHeaderText: {
    fontSize: 12,
    fontWeight: '600',
  },
  calendarGrid: {
    padding: 20,
  },
  calendarWeek: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  calendarDay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarDayItem: {
    aspectRatio: 1,
    borderRadius: 8,
  },
  calendarDaySelected: {},
  calendarDayToday: {
    borderWidth: 1,
    borderRadius: 8,
  },
  calendarDayText: {                    fontSize: 14,
                    fontWeight: '500',
                  },
  calendarDayTextSelected: {
    fontWeight: '700',
  },
  calendarDayTextToday: {
    fontWeight: '700',
  },
  successModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  successModalContent: {
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    width: '100%',
    maxWidth: 400,
  },
  successIconContainer: {
    marginBottom: 20,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 16,
  },
  successMessage: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 24,
  },
  successButton: {
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
    marginBottom: 12,
  },
  successButtonText: {
    color: '#000000',
    fontSize: 16,
    fontWeight: '700',
  },
  successSecondaryButton: {
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
  },
  successSecondaryText: {
    fontSize: 14,
    fontWeight: '600',
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  modalBackButton: {
    width: 40,
    height: 40,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 20,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 12,
  },
  clientsList: {
    paddingHorizontal: 20,
  },
  clientItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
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
  clientItemName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
  },
  clientItemCompany: {
    fontSize: 14,
    marginBottom: 2,
  },
  clientItemEmail: {
    fontSize: 12,
  },
  productsList: {
    paddingHorizontal: 20,
  },
  productItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  productIcon: {
    width: 44,
    height: 44,
    borderRadius: 8,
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
  productDescription: {
    fontSize: 12,
  },
  productPriceContainer: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  productPrice: {
    fontSize: 14,
    fontWeight: '600',
  },
  noResults: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 80,
  },
  noResultsText: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 8,
  },
  noResultsSubtext: {
    fontSize: 14,
    textAlign: 'center',
  },
});