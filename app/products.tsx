import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Alert,
  ScrollView,
  Platform,
  Modal,
  FlatList,
  Animated,
  Dimensions,
} from 'react-native';
import Icon from 'react-native-vector-icons/FontAwesome6';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from './contexts/ThemeContext';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width, height } = Dimensions.get('window');

// Cache key
const CACHE_KEYS = {
  PRODUCTS: '@cache:products',
};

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

// Supabase configuration
const supabaseUrl = 'https://balpwwwsmekiwtznuqnd.supabase.co';
const supabaseAnonKey = 'sb_publishable_MXWTSjd8S8no2SgVip5RPw_DNhJsk6e';

let supabase: any = null;

const getSupabaseClient = () => {
  if (typeof window === 'undefined') return null;
  
  if (!supabase) {
    const { createClient } = require('@supabase/supabase-js');
    
    supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  
  return supabase;
};

type Product = {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  stock: number;
  created_at: string;
};

// GLOBAL CACHE - persists across component remounts
let cachedProducts: Product[] = [];
let cacheLoaded = false;
let isFetching = false;
let lastFetchTime = 0;
const FETCH_DEBOUNCE_MS = 10000;

export default function ProductsScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [products, setProducts] = useState<Product[]>(cachedProducts);
  const [loading, setLoading] = useState(!cacheLoaded);
  const [refreshing, setRefreshing] = useState(false);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [currentProduct, setCurrentProduct] = useState<Product | null>(null);
  const [isClient, setIsClient] = useState(false);
  const [tableName, setTableName] = useState<string>('products');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);

  // Network state
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);
  const [networkAlertType, setNetworkAlertType] = useState<'error' | 'success'>('error');
  const networkAlertAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: '',
    category: '',
    stock: '',
  });

  // Shimmer Components
  const ShimmerBlock = ({ width, height, isDark, style }: { width: number | string; height: number; isDark: boolean; style?: any }) => {
    const baseColor = isDark ? '#1a1c21' : '#E5E5E5';
    return (
      <View style={[{ width, height, backgroundColor: baseColor, borderRadius: 7 }, style]} />
    );
  };

  const ShimmerStatsCard = ({ isDark }: { isDark: boolean }) => (
    <View style={[styles.statItem, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5' }]}>
      <ShimmerBlock width={40} height={40} isDark={isDark} style={{ borderRadius: 20 }} />
      <View style={styles.statInfo}>
        <ShimmerBlock width={50} height={16} isDark={isDark} style={{ marginBottom: 4 }} />
        <ShimmerBlock width={60} height={11} isDark={isDark} />
      </View>
    </View>
  );

  const ShimmerProductCard = ({ isDark }: { isDark: boolean }) => (
    <View style={[styles.productCard, { backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF', borderColor: isDark ? '#333333' : '#E5E5E5' }]}>
      <View style={styles.productHeader}>
        <View style={styles.productTitleContainer}>
          <ShimmerBlock width={16} height={16} isDark={isDark} style={{ borderRadius: 4 }} />
          <ShimmerBlock width={150} height={16} isDark={isDark} />
        </View>
        <View style={styles.productActions}>
          <ShimmerBlock width={32} height={32} isDark={isDark} style={{ borderRadius: 6 }} />
          <ShimmerBlock width={32} height={32} isDark={isDark} style={{ borderRadius: 6 }} />
        </View>
      </View>
      <ShimmerBlock width="100%" height={40} isDark={isDark} style={{ marginBottom: 10, borderRadius: 4 }} />
      <View style={styles.productDetails}>
        <View style={styles.detailRow}>
          <ShimmerBlock width={100} height={12} isDark={isDark} />
          <ShimmerBlock width={70} height={12} isDark={isDark} />
        </View>
        <View style={[styles.priceRow, { borderTopColor: isDark ? '#333333' : '#E5E5E5' }]}>
          <ShimmerBlock width={40} height={13} isDark={isDark} />
          <ShimmerBlock width={80} height={18} isDark={isDark} />
        </View>
      </View>
    </View>
  );

  // ============ CACHE FUNCTIONS ============
  
  const loadFromCache = async () => {
    try {
      const cached = await AsyncStorage.getItem(CACHE_KEYS.PRODUCTS);
      if (cached) {
        const parsed = JSON.parse(cached);
        cachedProducts = parsed;
        setProducts(parsed);
        cacheLoaded = true;
        setLoading(false);
        console.log('✅ Loaded products from cache');
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error loading products from cache:', error);
      return false;
    }
  };

  const saveToCache = async (productsData: Product[]) => {
    try {
      await AsyncStorage.setItem(CACHE_KEYS.PRODUCTS, JSON.stringify(productsData));
      cachedProducts = productsData;
      setProducts(productsData);
      console.log('💾 Saved products to cache');
    } catch (error) {
      console.error('Error saving products to cache:', error);
    }
  };

  // ============ DATA LOADING ============
  
  const loadProducts = async () => {
    if (isFetching) return;
    
    const now = Date.now();
    if (now - lastFetchTime < FETCH_DEBOUNCE_MS && cacheLoaded) {
      console.log('⏳ Skipping fetch - too soon (debounced)');
      return;
    }
    
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      if (!cacheLoaded) setLoading(false);
      return;
    }

    try {
      isFetching = true;
      lastFetchTime = now;
      console.log('🌐 Fetching products from Supabase...');
      
      const client = getSupabaseClient();
      if (!client) return;

      const { data, error } = await client
        .from(tableName)
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        if (error.message.includes('does not exist')) {
          await checkAvailableTables();
          return;
        }
        throw error;
      }
      
      const productsData = data || [];
      await saveToCache(productsData);
      cacheLoaded = true;
      console.log('✅ Products fetched and cached');
    } catch (error: any) {
      console.error('Load products error:', error);
      if (!cacheLoaded) {
        if (!isConnected) {
          showNetworkMessage('error');
        } else {
          Alert.alert('Error', 'Failed to load products: ' + error.message);
        }
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
      isFetching = false;
    }
  };

  // Initialize - load from cache first
  const initialize = async () => {
    setLoading(true);
    const hasCache = await loadFromCache();
    
    if (hasCache) {
      // Background fetch
      loadProducts();
    } else {
      // No cache - fetch from network
      await loadProducts();
    }
  };

  const checkAvailableTables = async () => {
    try {
      const client = getSupabaseClient();
      if (!client) return;

      const possibleTables = ['products', 'inventory', 'items'];

      for (const table of possibleTables) {
        const { data, error } = await client
          .from(table)
          .select('id')
          .limit(1);

        if (!error && data !== null) {
          setTableName(table);
          return;
        }
      }
    } catch (error) {
      console.error('Error checking tables:', error);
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
            loadProducts();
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

  // Set client-side flag and initialize
  useEffect(() => {
    setIsClient(true);
  }, []);

  // Initialize on mount
  useEffect(() => {
    if (!isClient) return;
    
    const init = async () => {
      try {
        await checkAvailableTables();
        await initialize();
      } catch (error) {
        console.error('Error initializing:', error);
        Alert.alert('Error', 'Failed to connect to database.');
        setLoading(false);
      }
    };

    init();
  }, [isClient]);

  // On focus - background refresh
  useFocusEffect(
    useCallback(() => {
      console.log('📍 Products screen focused');
      NetInfo.fetch().then(networkState => {
        if (networkState.isConnected && cacheLoaded) {
          loadProducts();
        }
      });
      return () => {};
    }, [])
  );

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      price: '',
      category: '',
      stock: '',
    });
    setCurrentProduct(null);
    setIsEditing(false);
  };

  const openAddModal = () => {
    resetForm();
    setIsModalVisible(true);
  };

  const openEditModal = (product: Product) => {
    setCurrentProduct(product);
    setFormData({
      name: product.name,
      description: product.description || '',
      price: product.price.toString(),
      category: product.category || '',
      stock: product.stock.toString(),
    });
    setIsEditing(true);
    setIsModalVisible(true);
  };

  const openDeleteModal = (product: Product) => {
    setProductToDelete(product);
    setShowDeleteModal(true);
  };

  const validateForm = (): boolean => {
    if (!formData.name.trim()) {
      Alert.alert('Error', 'Product name is required');
      return false;
    }

    if (!formData.price.trim()) {
      Alert.alert('Error', 'Price is required');
      return false;
    }

    const price = parseFloat(formData.price);
    if (isNaN(price) || price < 0) {
      Alert.alert('Error', 'Please enter a valid price');
      return false;
    }

    const stock = formData.stock.trim() ? parseInt(formData.stock) : 0;
    if (isNaN(stock) || stock < 0) {
      Alert.alert('Error', 'Please enter a valid stock quantity');
      return false;
    }

    return true;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      return;
    }

    try {
      const client = getSupabaseClient();
      if (!client) return;

      const price = parseFloat(formData.price);
      const stock = formData.stock.trim() ? parseInt(formData.stock) : 0;

      const productData = {
        name: formData.name.trim(),
        description: formData.description.trim(),
        price: price,
        category: formData.category.trim(),
        stock: stock,
        updated_at: new Date().toISOString(),
      };

      if (isEditing && currentProduct) {
        const { error } = await client
          .from(tableName)
          .update(productData)
          .eq('id', currentProduct.id);

        if (error) throw error;
        Alert.alert('Success', 'Product updated successfully!');
      } else {
        const { error } = await client
          .from(tableName)
          .insert([productData]);

        if (error) throw error;
        Alert.alert('Success', 'Product added successfully!');
      }

      await loadProducts();
      setIsModalVisible(false);
      resetForm();
    } catch (error: any) {
      Alert.alert('Error', 'Operation failed: ' + error.message);
    }
  };

  const handleDelete = async () => {
    if (!productToDelete) return;

    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      showNetworkMessage('error');
      return;
    }

    try {
      const client = getSupabaseClient();
      if (!client) return;

      const { error } = await client
        .from(tableName)
        .delete()
        .eq('id', productToDelete.id);

      if (error) throw error;

      Alert.alert('Success', 'Product deleted successfully!');
      setShowDeleteModal(false);
      setProductToDelete(null);
      await loadProducts();
    } catch (error: any) {
      Alert.alert('Error', 'Delete failed: ' + error.message);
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
        <View style={styles.logo}>
          <Icon name="box" size={20} color={colors.text} />
          <Text style={[styles.logoText, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Products</Text>
        </View>
        <TouchableOpacity
          style={[styles.refreshButton, { backgroundColor: `${colors.text}10` }]}
          onPress={loadProducts}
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

  const renderProductItem = ({ item }: { item: Product }) => (
    <View style={[styles.productCard, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
      <View style={styles.productHeader}>
        <View style={styles.productTitleContainer}>
          <Icon name="box" size={16} color={colors.textMuted} />
          <Text style={[styles.productName, { color: colors.text, fontFamily: 'Orbitron-Bold' }]} numberOfLines={1}>
            {item.name}
          </Text>
        </View>
        <View style={styles.productActions}>
          <TouchableOpacity
            style={[styles.actionButton, styles.editButton]}
            onPress={() => openEditModal(item)}
          >
            <Icon name="pencil" size={12} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.deleteButton]}
            onPress={() => openDeleteModal(item)}
          >
            <Icon name="trash" size={12} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      {item.description ? (
        <Text style={[styles.productDescription, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]} numberOfLines={2}>
          {item.description}
        </Text>
      ) : null}

      <View style={styles.productDetails}>
        <View style={styles.detailRow}>
          <View style={styles.detailItem}>
            <Icon name="tag" size={12} color={colors.textMuted} />
            <Text style={[styles.detailLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Category:</Text>
            <Text style={[styles.detailValue, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>
              {item.category || 'Uncategorized'}
            </Text>
          </View>
          <View style={styles.detailItem}>
            <Icon name="layer-group" size={12} color={colors.textMuted} />
            <Text style={[styles.detailLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Stock:</Text>
            <Text
              style={[
                styles.stockValue,
                { fontFamily: 'Orbitron-Bold' },
                item.stock === 0 && { color: colors.error },
                item.stock > 0 && item.stock <= 5 && { color: colors.warning },
                item.stock > 5 && { color: colors.success },
              ]}
            >
              {item.stock}
            </Text>
          </View>
        </View>

        <View style={[styles.priceRow, { borderTopColor: colors.border }]}>
          <Text style={[styles.priceLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Price:</Text>
          <Text style={[styles.priceValue, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
            KES {parseFloat(item.price.toString()).toLocaleString('en-KE', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </Text>
        </View>
      </View>
    </View>
  );

  const renderAddEditModal = () => (
    <Modal
      visible={isModalVisible}
      animationType="slide"
      transparent={false}
      onRequestClose={() => {
        setIsModalVisible(false);
        resetForm();
      }}
    >
      <SafeAreaView style={[styles.fullModalContainer, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
        
        <View style={[styles.fullModalHeader, { borderBottomColor: colors.border }]}>
          <TouchableOpacity
            style={[styles.fullModalCloseButton, { backgroundColor: `${colors.text}10` }]}
            onPress={() => {
              setIsModalVisible(false);
              resetForm();
            }}
          >
            <Icon name="times" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.fullModalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
            {isEditing ? 'Edit Product' : 'Add New Product'}
          </Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView 
          style={styles.fullModalBody}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.fullModalContent}
        >
          <View style={styles.formGroup}>
            <Text style={[styles.formLabel, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>
              Product Name <Text style={styles.requiredStar}>*</Text>
            </Text>
            <View style={[styles.inputContainer, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
              <Icon name="box" size={18} color={colors.textMuted} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}
                placeholder="Enter product name"
                placeholderTextColor={colors.textMuted}
                value={formData.name}
                onChangeText={(text) => handleInputChange('name', text)}
              />
            </View>
          </View>

          <View style={styles.formGroup}>
            <Text style={[styles.formLabel, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>Description</Text>
            <View style={[styles.inputContainer, styles.textareaContainer, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
              <Icon name="file-lines" size={18} color={colors.textMuted} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, styles.textarea, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}
                placeholder="Enter product description"
                placeholderTextColor={colors.textMuted}
                value={formData.description}
                onChangeText={(text) => handleInputChange('description', text)}
                multiline={true}
                numberOfLines={4}
              />
            </View>
          </View>

          <View style={styles.formGroup}>
            <Text style={[styles.formLabel, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>Category</Text>
            <View style={[styles.inputContainer, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
              <Icon name="tag" size={18} color={colors.textMuted} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}
                placeholder="e.g., Electronics, Clothing, Food"
                placeholderTextColor={colors.textMuted}
                value={formData.category}
                onChangeText={(text) => handleInputChange('category', text)}
              />
            </View>
          </View>

          <View style={styles.formGroup}>
            <Text style={[styles.formLabel, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>
              Price (KES) <Text style={styles.requiredStar}>*</Text>
            </Text>
            <View style={[styles.inputContainer, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
              <Icon name="money-bill" size={18} color={colors.textMuted} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}
                placeholder="0.00"
                placeholderTextColor={colors.textMuted}
                value={formData.price}
                onChangeText={(text) => handleInputChange('price', text)}
                keyboardType="decimal-pad"
              />
            </View>
          </View>

          <View style={styles.formGroup}>
            <Text style={[styles.formLabel, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>Stock Quantity</Text>
            <View style={[styles.inputContainer, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
              <Icon name="layer-group" size={18} color={colors.textMuted} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                value={formData.stock}
                onChangeText={(text) => handleInputChange('stock', text)}
                keyboardType="number-pad"
              />
            </View>
          </View>
        </ScrollView>

        <View style={[styles.fullModalFooter, { borderTopColor: colors.border, paddingBottom: insets.bottom + 20 }]}>
          <TouchableOpacity
            style={[styles.fullModalButton, styles.cancelFullButton, { backgroundColor: colors.cardSecondary, borderColor: colors.border }, !isDark && lightShadow]}
            onPress={() => {
              setIsModalVisible(false);
              resetForm();
            }}
          >
            <Text style={[styles.cancelFullButtonText, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.fullModalButton, styles.submitFullButton, { backgroundColor: colors.primary }]}
            onPress={handleSubmit}
          >
            <Text style={[styles.submitFullButtonText, { color: '#FFFFFF', fontFamily: 'Orbitron-Bold' }]}>
              {isEditing ? 'Update Product' : 'Add Product'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );

  const renderDeleteModal = () => (
    <Modal
      visible={showDeleteModal}
      transparent={true}
      animationType="fade"
      onRequestClose={() => setShowDeleteModal(false)}
    >
      <View style={styles.deleteModalOverlay}>
        <View style={[styles.deleteModalContent, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
          <View style={styles.deleteModalIconContainer}>
            <View style={[styles.deleteModalIcon, { backgroundColor: `${colors.error}20`, borderColor: colors.error }]}>
              <Icon name="trash" size={40} color={colors.error} />
            </View>
          </View>
          
          <Text style={[styles.deleteModalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Delete Product</Text>
          <Text style={[styles.deleteModalMessage, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>
            Are you sure you want to delete "{productToDelete?.name}"?
          </Text>
          <Text style={[styles.deleteModalWarning, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
            This action cannot be undone.
          </Text>
          
          <View style={styles.deleteModalButtons}>
            <TouchableOpacity
              style={[styles.deleteModalButton, styles.deleteModalCancelButton, { backgroundColor: colors.cardSecondary, borderColor: colors.border }]}
              onPress={() => setShowDeleteModal(false)}
            >
              <Text style={[styles.deleteModalCancelText, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.deleteModalButton, styles.deleteModalConfirmButton, { backgroundColor: colors.error }]}
              onPress={handleDelete}
            >
              <Icon name="trash" size={14} color="#FFFFFF" />
              <Text style={[styles.deleteModalConfirmText, { fontFamily: 'Orbitron-Bold', color: '#FFFFFF' }]}>Delete</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const totalProducts = products.length;
  const totalStock = products.reduce((sum, p) => sum + (p.stock || 0), 0);

  // Show shimmer only on first load with no cache
  const showShimmer = loading && !cacheLoaded;

  if (showShimmer) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
        <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
          <View style={styles.headerContent}>
            <TouchableOpacity
              style={[styles.backButton, { backgroundColor: `${colors.text}10` }]}
              onPress={() => router.back()}
            >
              <Icon name="arrow-left" size={20} color={colors.text} />
            </TouchableOpacity>
            <View style={styles.logo}>
              <Icon name="box" size={20} color={colors.text} />
              <Text style={[styles.logoText, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Products</Text>
            </View>
            <TouchableOpacity
              style={[styles.refreshButton, { backgroundColor: `${colors.text}10` }]}
              onPress={loadProducts}
            >
              <Icon name="rotate" size={16} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>
        
        <View style={[styles.mainContent, { paddingBottom: insets.bottom + 20 }]}>
          <View style={styles.statsBar}>
            <ShimmerStatsCard isDark={isDark} />
            <ShimmerStatsCard isDark={isDark} />
          </View>
          
          <View style={[styles.addButton, { backgroundColor: colors.primary, opacity: 0.7 }]}>
            <Icon name="plus" size={16} color="#FFFFFF" />
            <Text style={[styles.addButtonText, { fontFamily: 'Orbitron-Bold', color: '#FFFFFF' }]}>Add New Product</Text>
          </View>
          
          <View style={styles.listContent}>
            <ShimmerProductCard isDark={isDark} />
            <ShimmerProductCard isDark={isDark} />
            <ShimmerProductCard isDark={isDark} />
            <ShimmerProductCard isDark={isDark} />
            <ShimmerProductCard isDark={isDark} />
            <ShimmerProductCard isDark={isDark} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      {renderNetworkAlert()}
      {renderHeader()}
      
      <View style={[styles.mainContent, { paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.statsBar}>
          <View style={[styles.statItem, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
            <View style={[styles.statIcon, { backgroundColor: `${colors.text}15` }]}>
              <Icon name="box" size={20} color={colors.text} />
            </View>
            <View style={styles.statInfo}>
              <Text style={[styles.statNumber, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{totalProducts}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Total Products</Text>
            </View>
          </View>
          
          <View style={[styles.statItem, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
            <View style={[styles.statIcon, { backgroundColor: `${colors.success}15` }]}>
              <Icon name="layer-group" size={20} color={colors.success} />
            </View>
            <View style={styles.statInfo}>
              <Text style={[styles.statNumber, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{totalStock.toLocaleString()}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Total Stock</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.addButton, { backgroundColor: colors.primary }, !isDark && lightShadow]}
          onPress={openAddModal}
        >
          <Icon name="plus" size={16} color={isDark ? '#000000' : '#FFFFFF'} />
          <Text style={[styles.addButtonText, { fontFamily: 'Orbitron-Bold', color: isDark ? '#000000' : '#FFFFFF' }]}>
            Add New Product
          </Text>
        </TouchableOpacity>
        
        {products.length === 0 ? (
          <View style={[styles.emptyState, !isDark && lightShadow]}>
            <Icon name="box-open" size={60} color={colors.textMuted} />
            <Text style={[styles.emptyStateTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>No Products Found</Text>
            <Text style={[styles.emptyStateText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
              Add your first product to get started
            </Text>
            <TouchableOpacity
              style={[styles.emptyStateButton, { backgroundColor: colors.primary }]}
              onPress={openAddModal}
            >
              <Icon name="plus" size={14} color="#FFFFFF" />
              <Text style={[styles.emptyStateButtonText, { fontFamily: 'Orbitron-Bold', color: '#FFFFFF' }]}>Add First Product</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={products}
            renderItem={renderProductItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshing={refreshing}
            onRefresh={loadProducts}
          />
        )}
      </View>

      {renderAddEditModal()}
      {renderDeleteModal()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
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
  logo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoText: {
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
  mainContent: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  statsBar: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  statItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 7,
    padding: 12,
    borderWidth: 1,
    gap: 10,
  },
  statIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statInfo: {
    flex: 1,
  },
  statNumber: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 11,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 7,
    marginBottom: 16,
  },
  addButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  listContent: {
    gap: 10,
    paddingBottom: 30,
  },
  productCard: {
    borderRadius: 7,
    borderWidth: 1,
    padding: 12,
  },
  productHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  productTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  productName: {
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  productActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionButton: {
    width: 32,
    height: 32,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  editButton: {
    backgroundColor: '#3b82f6',
  },
  deleteButton: {
    backgroundColor: '#ef4444',
  },
  productDescription: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 10,
  },
  productDetails: {
    gap: 6,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  detailLabel: {
    fontSize: 11,
  },
  detailValue: {
    fontSize: 12,
    fontWeight: '500',
  },
  stockValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
    marginTop: 4,
    borderTopWidth: 0.5,
  },
  priceLabel: {
    fontSize: 12,
  },
  priceValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 6,
  },
  emptyStateText: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 24,
    paddingHorizontal: 20,
  },
  emptyStateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 7,
  },
  emptyStateButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  fullModalContainer: {
    flex: 1,
  },
  fullModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  fullModalCloseButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullModalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  fullModalBody: {
    flex: 1,
  },
  fullModalContent: {
    padding: 16,
    paddingBottom: 40,
  },
  fullModalFooter: {
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    borderTopWidth: 1,
  },
  fullModalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelFullButton: {
    borderWidth: 1,
  },
  submitFullButton: {},
  cancelFullButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  submitFullButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  formGroup: {
    marginBottom: 20,
  },
  formLabel: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 6,
  },
  requiredStar: {
    color: '#ef4444',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 7,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  textareaContainer: {
    alignItems: 'flex-start',
    minHeight: 90,
  },
  inputIcon: {
    marginRight: 10,
    marginTop: 2,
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
  deleteModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  deleteModalContent: {
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    width: '100%',
    maxWidth: 320,
  },
  deleteModalIconContainer: {
    marginBottom: 16,
  },
  deleteModalIcon: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
  },
  deleteModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 10,
    textAlign: 'center',
  },
  deleteModalMessage: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 6,
  },
  deleteModalWarning: {
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 20,
  },
  deleteModalButtons: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  deleteModalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  deleteModalCancelButton: {
    borderWidth: 1,
  },
  deleteModalConfirmButton: {},
  deleteModalCancelText: {
    fontSize: 14,
    fontWeight: '600',
  },
  deleteModalConfirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});