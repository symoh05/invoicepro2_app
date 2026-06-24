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
  TextInput,
  Modal,
  Dimensions,
  Animated,
  BackHandler,
} from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/FontAwesome6';
import { useTheme } from './contexts/ThemeContext';

const { width, height } = Dimensions.get('window');
const SUPABASE_URL = 'https://balpwwwsmekiwtznuqnd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_MXWTSjd8S8no2SgVip5RPw_DNhJsk6e';

type QuotationItem = {
  id?: string;
  name: string;
  description?: string;
  quantity: number;
  unit_price: number;
  total: number;
};

type Quotation = {
  id: string;
  quotation_number: string;
  client_name: string;
  client_email?: string;
  client_phone?: string;
  client_address?: string;
  issue_date: string;
  valid_until: string;
  items: QuotationItem[];
  subtotal: number;
  discount: number;
  total: number;
  notes?: string;
  status: string;
};

// Shimmer Component
const ShimmerWave = ({ width, height, style, isDark, borderRadius = 7 }: { width: number | string; height: number; style?: any; isDark: boolean; borderRadius?: number }) => {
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
    <View style={[{ width, height, backgroundColor: baseColor, borderRadius, overflow: 'hidden' }, style]}>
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

export default function EditQuotationScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [quotation, setQuotation] = useState<Quotation | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{ index: number; name: string } | null>(null);
  const [showExitConfirmation, setShowExitConfirmation] = useState(false);
  
  // Original data to track changes
  const [originalFormData, setOriginalFormData] = useState({
    client_name: '',
    client_email: '',
    client_phone: '',
    client_address: '',
    notes: '',
    issue_date: '',
    valid_until: '',
  });
  const [originalItems, setOriginalItems] = useState<QuotationItem[]>([]);
  
  const [formData, setFormData] = useState({
    client_name: '',
    client_email: '',
    client_phone: '',
    client_address: '',
    notes: '',
    issue_date: '',
    valid_until: '',
  });
  const [items, setItems] = useState<QuotationItem[]>([]);

  // Check if there are unsaved changes
  const hasUnsavedChanges = useCallback(() => {
    const formChanged = 
      formData.client_name !== originalFormData.client_name ||
      formData.client_email !== originalFormData.client_email ||
      formData.client_phone !== originalFormData.client_phone ||
      formData.client_address !== originalFormData.client_address ||
      formData.notes !== originalFormData.notes;
    
    const itemsChanged = JSON.stringify(items) !== JSON.stringify(originalItems);
    
    return formChanged || itemsChanged;
  }, [formData, items, originalFormData, originalItems]);

  // Handle back button press
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        if (hasUnsavedChanges()) {
          setShowExitConfirmation(true);
          return true;
        }
        return false;
      };

      const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => subscription.remove();
    }, [hasUnsavedChanges])
  );

  const fetchQuotation = useCallback(async () => {
    try {
      setLoading(true);
      console.log('Fetching quotation with id:', id);
      
      const response = await fetch(
        `${SUPABASE_URL}/rest/v1/quotations?id=eq.${id}&select=*`,
        {
          headers: {
            'apikey': SUPABASE_KEY,
            'Authorization': `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (!response.ok) throw new Error('Failed to fetch quotation');
      
      const data = await response.json();
      console.log('Quotation data received:', data);
      
      if (data && data.length > 0) {
        const quotationData = data[0];
        let parsedItems: QuotationItem[] = [];
        
        try {
          const rawItems = typeof quotationData.items === 'string' 
            ? JSON.parse(quotationData.items) 
            : quotationData.items;
          
          if (Array.isArray(rawItems)) {
            parsedItems = rawItems.map((item, idx) => ({
              id: item.id || idx.toString(),
              name: item.name || item.description || 'Item',
              description: item.description || '',
              quantity: Number(item.quantity) || 1,
              unit_price: Number(item.unit_price) || Number(item.price) || 0,
              total: Number(item.total) || (Number(item.quantity) * (Number(item.unit_price) || Number(item.price))) || 0,
            }));
          }
        } catch (err) {
          console.error('Error parsing items:', err);
        }
        
        setQuotation(quotationData);
        const newFormData = {
          client_name: quotationData.client_name || '',
          client_email: quotationData.client_email || '',
          client_phone: quotationData.client_phone || '',
          client_address: quotationData.client_address || '',
          notes: quotationData.notes || '',
          issue_date: quotationData.issue_date || '',
          valid_until: quotationData.valid_until || '',
        };
        setFormData(newFormData);
        setOriginalFormData(newFormData);
        setItems(parsedItems);
        setOriginalItems(JSON.parse(JSON.stringify(parsedItems)));
      } else {
        console.log('No quotation found with id:', id);
        Alert.alert('Error', 'Quotation not found');
        router.back();
      }
    } catch (err) {
      console.error('Error fetching quotation:', err);
      Alert.alert('Error', 'Failed to load quotation');
      router.back();
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    if (id) {
      fetchQuotation();
    } else {
      console.log('No id provided');
      Alert.alert('Error', 'Quotation ID not provided');
      router.back();
    }
  }, [id, fetchQuotation, router]);

  const addItem = () => {
    const newItem: QuotationItem = {
      id: Date.now().toString(),
      name: '',
      description: '',
      quantity: 1,
      unit_price: 0,
      total: 0,
    };
    setItems([newItem, ...items]);
  };

  const updateItem = (index: number, field: keyof QuotationItem, value: any) => {
    const updatedItems = [...items];
    updatedItems[index] = { ...updatedItems[index], [field]: value };
    
    if (field === 'quantity' || field === 'unit_price') {
      updatedItems[index].total = updatedItems[index].quantity * updatedItems[index].unit_price;
    }
    
    setItems(updatedItems);
  };

  const confirmDeleteItem = (index: number) => {
    setItemToDelete({
      index: index,
      name: items[index].name || `Item ${index + 1}`
    });
  };

  const handleDeleteItem = () => {
    if (itemToDelete) {
      const updatedItems = items.filter((_, i) => i !== itemToDelete.index);
      setItems(updatedItems);
      setItemToDelete(null);
    }
  };

  const calculateSubtotal = () => {
    return items.reduce((sum, item) => sum + (item.quantity * item.unit_price), 0);
  };

  const calculateTotal = () => {
    return calculateSubtotal() - (quotation?.discount || 0);
  };

  const formatDateForInput = (dateString: string) => {
    if (!dateString) return '';
    return dateString.split('T')[0];
  };

  const saveChanges = async () => {
    if (!formData.client_name.trim()) {
      Alert.alert('Error', 'Client name is required');
      return;
    }
    
    if (items.length === 0) {
      Alert.alert('Error', 'At least one item is required');
      return;
    }
    
    for (const item of items) {
      if (!item.name.trim()) {
        Alert.alert('Error', 'All items must have a name');
        return;
      }
    }
    
    const subtotal = calculateSubtotal();
    const total = calculateTotal();
    
    setSaving(true);
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/quotations?id=eq.${id}`, {
        method: 'PATCH',
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_name: formData.client_name,
          client_email: formData.client_email,
          client_phone: formData.client_phone,
          client_address: formData.client_address,
          notes: formData.notes,
          items: items,
          subtotal: subtotal,
          total: total,
        }),
      });
      
      // Update original data after successful save
      setOriginalFormData({ ...formData });
      setOriginalItems(JSON.parse(JSON.stringify(items)));
      
      setShowSuccessModal(true);
      setTimeout(() => {
        setShowSuccessModal(false);
        router.back();
      }, 2000);
    } catch (err) {
      console.error('Error saving changes:', err);
      Alert.alert('Error', 'Failed to save changes');
    } finally {
      setSaving(false);
    }
  };

  const handleExit = () => {
    setShowExitConfirmation(false);
    router.back();
  };

  const formatCurrency = (amount: number) => {
    return `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2 })}`;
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

  // Loading state
  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
        <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
          <TouchableOpacity style={[styles.backButton, { backgroundColor: `${colors.text}10` }]}>
            <Icon name="arrow-left" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Edit Quotation</Text>
          <View style={[styles.saveButton, { backgroundColor: isDark ? '#FFFFFF' : '#1F2937', opacity: 0.5 }]}>
            <Text style={[styles.saveButtonText, { color: isDark ? '#1F2937' : '#FFFFFF', fontFamily: 'Orbitron-Bold' }]}>Save</Text>
          </View>
        </View>
        
        <ScrollView showsVerticalScrollIndicator={false} style={styles.content}>
          <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <ShimmerWave width={80} height={9} isDark={isDark} borderRadius={4} />
            <ShimmerWave width={120} height={16} isDark={isDark} style={{ marginTop: 4 }} borderRadius={4} />
          </View>
          
          <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.sectionHeader}>
              <ShimmerWave width={16} height={16} isDark={isDark} borderRadius={8} />
              <ShimmerWave width={100} height={14} isDark={isDark} borderRadius={4} />
            </View>
            <ShimmerWave width="100%" height={46} isDark={isDark} borderRadius={7} />
            <ShimmerWave width="100%" height={46} isDark={isDark} style={{ marginTop: 10 }} borderRadius={7} />
            <ShimmerWave width="100%" height={46} isDark={isDark} style={{ marginTop: 10 }} borderRadius={7} />
            <ShimmerWave width="100%" height={60} isDark={isDark} style={{ marginTop: 10 }} borderRadius={7} />
          </View>
          
          <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.sectionHeader}>
              <ShimmerWave width={16} height={16} isDark={isDark} borderRadius={8} />
              <ShimmerWave width={80} height={14} isDark={isDark} borderRadius={4} />
              <ShimmerWave width={50} height={24} isDark={isDark} borderRadius={6} />
            </View>
            {[1, 2].map((i) => (
              <View key={i} style={[styles.itemCard, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <View style={styles.itemHeader}>
                  <ShimmerWave width={50} height={10} isDark={isDark} borderRadius={4} />
                  <ShimmerWave width={16} height={16} isDark={isDark} borderRadius={8} />
                </View>
                <ShimmerWave width="100%" height={46} isDark={isDark} borderRadius={7} />
                <View style={styles.row}>
                  <ShimmerWave width="48%" height={46} isDark={isDark} borderRadius={7} />
                  <ShimmerWave width="48%" height={46} isDark={isDark} borderRadius={7} />
                </View>
                <View style={styles.itemTotal}>
                  <ShimmerWave width={40} height={10} isDark={isDark} borderRadius={4} />
                  <ShimmerWave width={80} height={14} isDark={isDark} borderRadius={4} />
                </View>
              </View>
            ))}
          </View>
          
          <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <ShimmerWave width="100%" height={16} isDark={isDark} borderRadius={4} />
            <ShimmerWave width="100%" height={16} isDark={isDark} style={{ marginTop: 6 }} borderRadius={4} />
            <ShimmerWave width="100%" height={24} isDark={isDark} style={{ marginTop: 8 }} borderRadius={4} />
          </View>
          
          <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.sectionHeader}>
              <ShimmerWave width={16} height={16} isDark={isDark} borderRadius={8} />
              <ShimmerWave width={50} height={14} isDark={isDark} borderRadius={4} />
            </View>
            <ShimmerWave width="100%" height={80} isDark={isDark} borderRadius={7} />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
        <TouchableOpacity 
          onPress={() => {
            if (hasUnsavedChanges()) {
              setShowExitConfirmation(true);
            } else {
              router.back();
            }
          }} 
          style={[styles.backButton, { backgroundColor: `${colors.text}10` }]}
        >
          <Icon name="arrow-left" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Edit Quotation</Text>
        <TouchableOpacity 
          onPress={saveChanges} 
          style={[styles.saveButton, { backgroundColor: isDark ? '#FFFFFF' : '#1F2937' }]} 
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color={isDark ? '#1F2937' : '#FFFFFF'} />
          ) : (
            <Text style={[styles.saveButtonText, { color: isDark ? '#1F2937' : '#FFFFFF', fontFamily: 'Orbitron-Bold' }]}>Save</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} style={styles.content} contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}>
        {/* Quotation Number Display */}
        <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.infoLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Quotation Number</Text>
          <Text style={[styles.infoValue, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{quotation?.quotation_number}</Text>
        </View>

        {/* Dates Section */}
        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.sectionHeader}>
            <Icon name="calendar" size={16} color={colors.textMuted} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Dates</Text>
          </View>
          
          <View style={styles.row}>
            <View style={[styles.field, { flex: 1, marginRight: 8 }]}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Issue Date</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular' }]}
                value={formatDateForInput(formData.issue_date)}
                onChangeText={(text) => setFormData({ ...formData, issue_date: text })}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textMuted}
              />
            </View>
            
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Valid Until</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular' }]}
                value={formatDateForInput(formData.valid_until)}
                onChangeText={(text) => setFormData({ ...formData, valid_until: text })}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textMuted}
              />
            </View>
          </View>
        </View>

        {/* Client Information Section */}
        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.sectionHeader}>
            <Icon name="user" size={16} color={colors.textMuted} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Client Information</Text>
          </View>
          
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Client Name *</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular' }]}
              value={formData.client_name}
              onChangeText={(text) => setFormData({ ...formData, client_name: text })}
              placeholder="Enter client name"
              placeholderTextColor={colors.textMuted}
            />
          </View>
          
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Email Address</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular' }]}
              value={formData.client_email}
              onChangeText={(text) => setFormData({ ...formData, client_email: text })}
              placeholder="Enter client email"
              placeholderTextColor={colors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>
          
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Phone Number</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular' }]}
              value={formData.client_phone}
              onChangeText={(text) => setFormData({ ...formData, client_phone: text })}
              placeholder="Enter phone number"
              placeholderTextColor={colors.textMuted}
              keyboardType="phone-pad"
            />
          </View>
          
          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Address</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular', minHeight: 60 }]}
              value={formData.client_address}
              onChangeText={(text) => setFormData({ ...formData, client_address: text })}
              placeholder="Enter client address"
              placeholderTextColor={colors.textMuted}
              multiline
              numberOfLines={2}
              textAlignVertical="top"
            />
          </View>
        </View>

        {/* Items Section */}
        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.sectionHeader}>
            <Icon name="shopping-bag" size={16} color={colors.textMuted} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Order Items</Text>
            <TouchableOpacity onPress={addItem} style={[styles.addButton, { backgroundColor: `${colors.text}15` }]}>
              <Icon name="plus" size={10} color={colors.text} />
              <Text style={[styles.addButtonText, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>Add</Text>
            </TouchableOpacity>
          </View>
          
          {items.map((item, index) => (
            <View key={item.id || index} style={[styles.itemCard, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <View style={styles.itemHeader}>
                <Text style={[styles.itemNumber, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Item {index + 1}</Text>
                <TouchableOpacity onPress={() => confirmDeleteItem(index)}>
                  <Icon name="trash-alt" size={12} color={colors.error} />
                </TouchableOpacity>
              </View>
              
              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Item Name *</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular' }]}
                  value={item.name}
                  onChangeText={(text) => updateItem(index, 'name', text)}
                  placeholder="Enter item name"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
              
              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Description (Optional)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular', minHeight: 60 }]}
                  value={item.description}
                  onChangeText={(text) => updateItem(index, 'description', text)}
                  placeholder="Enter item description"
                  placeholderTextColor={colors.textMuted}
                  multiline
                  numberOfLines={2}
                />
              </View>
              
              <View style={styles.row}>
                <View style={[styles.field, { flex: 1, marginRight: 8 }]}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Quantity</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular' }]}
                    value={item.quantity.toString()}
                    onChangeText={(text) => updateItem(index, 'quantity', Number(text) || 0)}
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
                    onChangeText={(text) => updateItem(index, 'unit_price', Number(text) || 0)}
                    keyboardType="numeric"
                    placeholder="0.00"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              </View>
              
              <View style={styles.itemTotal}>
                <Text style={[styles.itemTotalLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Total:</Text>
                <Text style={[styles.itemTotalValue, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(item.quantity * item.unit_price)}</Text>
              </View>
            </View>
          ))}
          
          {items.length === 0 && (
            <TouchableOpacity onPress={addItem} style={[styles.emptyItems, { borderColor: colors.border }]}>
              <Icon name="plus-circle" size={32} color={colors.textMuted} />
              <Text style={[styles.emptyItemsText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Add your first item</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Summary Section */}
        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Subtotal</Text>
            <Text style={[styles.summaryValue, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(calculateSubtotal())}</Text>
          </View>
          {quotation && quotation.discount > 0 && (
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Discount</Text>
              <Text style={[styles.summaryValue, { color: colors.error, fontFamily: 'Orbitron-Bold' }]}>-{formatCurrency(quotation.discount)}</Text>
            </View>
          )}
          <View style={[styles.summaryRow, styles.totalRow]}>
            <Text style={[styles.totalLabel, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Grand Total</Text>
            <Text style={[styles.totalValue, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{formatCurrency(calculateTotal())}</Text>
          </View>
        </View>

        {/* Notes Section */}
        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.sectionHeader}>
            <Icon name="note-sticky" size={16} color={colors.textMuted} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Notes</Text>
          </View>
          
          <TextInput
            style={[styles.notesInput, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, fontFamily: 'Orbitron-Regular', minHeight: 80 }]}
            value={formData.notes}
            onChangeText={(text) => setFormData({ ...formData, notes: text })}
            placeholder="Additional notes..."
            placeholderTextColor={colors.textMuted}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
        </View>
      </ScrollView>

      {/* Exit Confirmation Modal */}
      <Modal visible={showExitConfirmation} transparent animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowExitConfirmation(false)}>
          <View style={[styles.exitModalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.exitModalIcon, { backgroundColor: `${colors.warning}15` }]}>
              <Icon name="triangle-exclamation" size={40} color={colors.warning} />
            </View>
            <Text style={[styles.exitModalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Unsaved Changes</Text>
            <Text style={[styles.exitModalMessage, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
              You have unsaved changes. Are you sure you want to leave? Your changes will be lost.
            </Text>
            <View style={styles.exitModalActions}>
              <TouchableOpacity 
                style={[styles.exitModalCancelButton, { borderColor: colors.border }]}
                onPress={() => setShowExitConfirmation(false)}
              >
                <Text style={[styles.exitModalCancelText, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Stay</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.exitModalConfirmButton, { backgroundColor: colors.error }]}
                onPress={handleExit}
              >
                <Text style={[styles.exitModalConfirmText, { color: '#FFFFFF', fontFamily: 'Orbitron-Bold' }]}>Leave</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Delete Item Confirmation Modal */}
      <Modal visible={itemToDelete !== null} transparent animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setItemToDelete(null)}>
          <View style={[styles.deleteModalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.deleteModalIcon, { backgroundColor: `${colors.error}15` }]}>
              <Icon name="trash-alt" size={40} color={colors.error} />
            </View>
            <Text style={[styles.deleteModalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Delete Item</Text>
            <Text style={[styles.deleteModalMessage, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
              Are you sure you want to delete "{itemToDelete?.name}"? This action cannot be undone.
            </Text>
            <View style={styles.deleteModalActions}>
              <TouchableOpacity 
                style={[styles.deleteModalCancelButton, { borderColor: colors.border }]}
                onPress={() => setItemToDelete(null)}
              >
                <Text style={[styles.deleteModalCancelText, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.deleteModalConfirmButton, { backgroundColor: colors.error }]}
                onPress={handleDeleteItem}
              >
                <Text style={[styles.deleteModalConfirmText, { color: '#FFFFFF', fontFamily: 'Orbitron-Bold' }]}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Success Modal */}
      <Modal visible={showSuccessModal} transparent animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1}>
          <View style={[styles.successModalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.successModalIcon, { backgroundColor: `${colors.success}15` }]}>
              <Icon name="check-circle" size={50} color={colors.success} />
            </View>
            <Text style={[styles.successModalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Quotation Updated!</Text>
            <Text style={[styles.successModalMessage, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
              Your changes have been saved successfully.
            </Text>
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
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  saveButton: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  infoCard: {
    padding: 12,
    borderRadius: 7,
    borderWidth: 1,
    marginBottom: 12,
    alignItems: 'center',
  },
  infoLabel: {
    fontSize: 10,
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  section: {
    borderRadius: 7,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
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
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  addButtonText: {
    fontSize: 11,
    fontWeight: '600',
  },
  field: {
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: 7,
    padding: 12,
    fontSize: 14,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  itemCard: {
    borderRadius: 7,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  itemNumber: {
    fontSize: 11,
    fontWeight: '600',
  },
  itemTotal: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingTop: 8,
    borderTopWidth: 0.5,
    borderTopColor: '#E5E7EB',
  },
  itemTotalLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  itemTotalValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptyItems: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 7,
  },
  emptyItemsText: {
    fontSize: 13,
    marginTop: 8,
  },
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
    borderTopColor: '#E5E7EB',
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
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  exitModalContent: {
    width: width - 40,
    maxWidth: 340,
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  exitModalIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  exitModalTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 12,
  },
  exitModalMessage: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  exitModalActions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  exitModalCancelButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  exitModalCancelText: {
    fontSize: 14,
    fontWeight: '600',
  },
  exitModalConfirmButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  exitModalConfirmText: {
    fontSize: 14,
    fontWeight: '700',
  },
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
  deleteModalTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 12,
  },
  deleteModalMessage: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  deleteModalActions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  deleteModalCancelButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  deleteModalCancelText: {
    fontSize: 14,
    fontWeight: '600',
  },
  deleteModalConfirmButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  deleteModalConfirmText: {
    fontSize: 14,
    fontWeight: '700',
  },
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
  successModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
    textAlign: 'center',
  },
  successModalMessage: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
});