import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  useWindowDimensions,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import Icon from 'react-native-vector-icons/FontAwesome6';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from './contexts/ThemeContext';

// Supabase configuration
const SUPABASE_URL = 'https://balpwwwsmekiwtznuqnd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_MXWTSjd8S8no2SgVip5RPw_DNhJsk6e';

interface ClientFormData {
  name: string;
  email: string;
  phone: string;
  company: string;
  address: string;
  notes: string;
}

interface AlertMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
  duration?: number;
  showClose?: boolean;
}

// Shimmer Components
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

export default function AddClientScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const { colors, isDark } = useTheme();
  
  const [formData, setFormData] = useState<ClientFormData>({
    name: '',
    email: '',
    phone: '',
    company: '',
    address: '',
    notes: '',
  });
  
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Network state
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);
  const [networkAlertType, setNetworkAlertType] = useState<'error' | 'success'>('error');
  const networkAlertAnim = useRef(new Animated.Value(0)).current;

  // Custom alerts state
  const [alerts, setAlerts] = useState<AlertMessage[]>([]);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState<{
    title: string;
    message: string;
    type: 'success' | 'error' | 'warning';
    onConfirm: () => void;
    onCancel?: () => void;
  } | null>(null);

  // Reset form when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      // Don't reset if we just submitted successfully
      if (!isSubmitting) {
        resetForm();
      }
    }, [])
  );

  const resetForm = () => {
    setFormData({
      name: '',
      email: '',
      phone: '',
      company: '',
      address: '',
      notes: '',
    });
    setErrors({});
    setIsSubmitting(false);
  };

  // Network monitoring
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      const newIsConnected = state.isConnected;
      
      if (newIsConnected !== isConnected) {
        if (!newIsConnected) {
          showNetworkMessage('error');
        } else {
          showNetworkMessage('success');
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

  const showAlert = (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string, duration = 4000) => {
    const id = Date.now().toString();
    const newAlert: AlertMessage = { id, type, title, message, duration, showClose: true };
    
    setAlerts(prev => [...prev, newAlert]);
    
    if (duration > 0) {
      setTimeout(() => {
        removeAlert(id);
      }, duration);
    }
  };

  const removeAlert = (id: string) => {
    setAlerts(prev => prev.filter(alert => alert.id !== id));
  };

  const showConfirm = (
    title: string,
    message: string,
    type: 'success' | 'error' | 'warning',
    onConfirm: () => void,
    onCancel?: () => void
  ) => {
    setConfirmConfig({ title, message, type, onConfirm, onCancel });
    setShowConfirmModal(true);
  };

  const handleInputChange = (field: keyof ClientFormData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};
    
    if (!formData.name.trim()) {
      newErrors.name = 'Client name is required';
    } else if (formData.name.trim().length < 2) {
      newErrors.name = 'Name must be at least 2 characters';
    }
    
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }
    
    if (formData.phone) {
      const cleanedPhone = formData.phone.replace(/\s/g, '');
      if (!/^[0-9+\-\s()]{10,15}$/.test(cleanedPhone)) {
        newErrors.phone = 'Please enter a valid phone number (10-15 digits)';
      }
    }
    
    if (formData.notes && formData.notes.length > 500) {
      newErrors.notes = 'Notes cannot exceed 500 characters';
    }
    
    setErrors(newErrors);
    
    if (Object.keys(newErrors).length > 0) {
      showAlert('warning', 'Validation Error', 'Please check the form for errors before submitting.');
    }
    
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!isConnected) {
      showNetworkMessage('error');
      showAlert('error', 'Offline Mode', 'You need an internet connection to add a client. Please check your connection.');
      return;
    }

    if (!validateForm()) {
      return;
    }

    setLoading(true);
    setIsSubmitting(true);
    
    try {
      const clientData = {
        name: formData.name.trim(),
        email: formData.email.trim() || null,
        phone: formData.phone.trim() || null,
        company: formData.company.trim() || null,
        address: formData.address.trim() || null,
        notes: formData.notes.trim() || null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const response = await fetch(`${SUPABASE_URL}/rest/v1/clients`, {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation',
        },
        body: JSON.stringify(clientData),
      });

      if (response.ok) {
        showConfirm(
          'Success!',
          'Client added successfully! They will now appear in your clients list.',
          'success',
          () => {
            resetForm();
            router.push('/clients');
            showAlert('success', 'Client Added', 'The client has been successfully registered.');
          }
        );
      } else {
        const errorData = await response.json();
        console.error('API Error:', errorData);
        showAlert('error', 'Server Error', errorData.message || 'Failed to save client. Please try again.');
        setIsSubmitting(false);
      }
    } catch (error: any) {
      console.error('Error adding client:', error);
      
      if (error.message?.includes('Network request failed') || !isConnected) {
        showNetworkMessage('error');
        showAlert('error', 'Network Error', 'Failed to connect to the server. Please check your internet connection.');
      } else {
        showAlert('error', 'Unexpected Error', error.message || 'An unexpected error occurred. Please try again.');
      }
      setIsSubmitting(false);
    } finally {
      setLoading(false);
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
    const message = isError ? 'Check your internet connection' : 'Back online. Ready to add client.';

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

  const renderCustomAlert = (alert: AlertMessage) => {
    const getAlertStyles = () => {
      switch (alert.type) {
        case 'success':
          return {
            backgroundColor: `${colors.success}20`,
            borderColor: `${colors.success}40`,
            iconColor: colors.success,
            iconName: 'circle-check',
          };
        case 'error':
          return {
            backgroundColor: `${colors.error}20`,
            borderColor: `${colors.error}40`,
            iconColor: colors.error,
            iconName: 'circle-exclamation',
          };
        case 'warning':
          return {
            backgroundColor: `${colors.warning}20`,
            borderColor: `${colors.warning}40`,
            iconColor: colors.warning,
            iconName: 'triangle-exclamation',
          };
        case 'info':
          return {
            backgroundColor: `${colors.info}20`,
            borderColor: `${colors.info}40`,
            iconColor: colors.info,
            iconName: 'circle-info',
          };
      }
    };

    const stylesConfig = getAlertStyles();

    return (
      <View key={alert.id} style={[styles.customAlert, {
        backgroundColor: stylesConfig.backgroundColor,
        borderColor: stylesConfig.borderColor,
      }]}>
        <View style={[styles.customAlertIcon, { backgroundColor: `${stylesConfig.iconColor}20` }]}>
          <Icon name={stylesConfig.iconName as any} size={16} color={stylesConfig.iconColor} />
        </View>
        <View style={styles.customAlertText}>
          <Text style={[styles.customAlertTitle, { color: stylesConfig.iconColor, fontFamily: 'Orbitron-Bold' }]}>
            {alert.title}
          </Text>
          <Text style={[styles.customAlertMessage, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
            {alert.message}
          </Text>
        </View>
        {alert.showClose && (
          <TouchableOpacity 
            onPress={() => removeAlert(alert.id)}
            style={[styles.customAlertClose, { backgroundColor: `${stylesConfig.iconColor}20` }]}
          >
            <Icon name="xmark" size={12} color={stylesConfig.iconColor} />
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderConfirmModal = () => {
    if (!confirmConfig) return null;

    const getModalStyles = () => {
      switch (confirmConfig.type) {
        case 'success':
          return {
            iconColor: colors.success,
            iconName: 'check-circle',
            primaryButtonColor: colors.success,
          };
        case 'error':
          return {
            iconColor: colors.error,
            iconName: 'exclamation-circle',
            primaryButtonColor: colors.error,
          };
        case 'warning':
          return {
            iconColor: colors.warning,
            iconName: 'triangle-exclamation',
            primaryButtonColor: colors.warning,
          };
      }
    };

    const modalStyles = getModalStyles();

    return (
      <Modal
        visible={showConfirmModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowConfirmModal(false)}
      >
        <TouchableOpacity 
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowConfirmModal(false)}
        >
          <TouchableOpacity 
            style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }]}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <View style={[styles.modalIcon, { backgroundColor: `${modalStyles.iconColor}20` }]}>
                <Icon name={modalStyles.iconName as any} size={32} color={modalStyles.iconColor} />
              </View>
              <Text style={[styles.modalTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>{confirmConfig.title}</Text>
            </View>
            
            <View style={[styles.modalBody, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalMessage, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>{confirmConfig.message}</Text>
            </View>
            
            <View style={styles.modalActions}>
              {confirmConfig.onCancel && (
                <TouchableOpacity
                  style={[styles.modalButton, styles.modalCancelButton, { backgroundColor: colors.cardSecondary, borderColor: colors.border }]}
                  onPress={() => {
                    confirmConfig.onCancel?.();
                    setShowConfirmModal(false);
                  }}
                >
                  <Text style={[styles.modalCancelText, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Cancel</Text>
                </TouchableOpacity>
              )}
              
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: modalStyles.primaryButtonColor }]}
                onPress={() => {
                  confirmConfig.onConfirm();
                  setShowConfirmModal(false);
                }}
              >
                <Text style={[styles.modalConfirmText, { fontFamily: 'Orbitron-Bold' }]}>OK</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    );
  };

  const renderHeader = () => (
    <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
      <View style={styles.headerContent}>
        <TouchableOpacity
          style={[styles.backButton, { backgroundColor: `${colors.text}10` }]}
          onPress={() => {
            if (formData.name || formData.email || formData.phone) {
              showConfirm(
                'Discard Changes?',
                'You have unsaved changes. Are you sure you want to leave?',
                'warning',
                () => router.back(),
                () => {}
              );
            } else {
              router.back();
            }
          }}
        >
          <Icon name="arrow-left" size={16} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Add New Client</Text>
        <View style={{ width: 32 }} />
      </View>
      {!isConnected && (
        <View style={[styles.offlineBadge, { backgroundColor: `${colors.error}20` }]}>
          <Icon name="wifi-slash" size={10} color={colors.error} />
          <Text style={[styles.offlineBadgeText, { color: colors.error, fontFamily: 'Orbitron-Regular' }]}>Offline Mode</Text>
        </View>
      )}
    </View>
  );

  const renderFormField = (
    label: string,
    field: keyof ClientFormData,
    icon: string,
    placeholder: string,
    required: boolean = false,
    multiline: boolean = false,
    keyboardType: 'default' | 'email-address' | 'phone-pad' = 'default'
  ) => (
    <View style={styles.formGroup}>
      <View style={styles.labelContainer}>
        <Text style={[styles.label, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>
          {label}
          {required && <Text style={styles.requiredStar}> *</Text>}
        </Text>
        {errors[field] && (
          <View style={styles.errorContainer}>
            <Icon name="exclamation-circle" size={12} color={colors.error} />
            <Text style={[styles.errorText, { color: colors.error, fontFamily: 'Orbitron-Regular' }]}>{errors[field]}</Text>
          </View>
        )}
      </View>
      <View style={[styles.inputContainer, { backgroundColor: colors.card, borderColor: colors.border }, errors[field] && styles.inputError]}>
        <Icon name={icon as any} size={16} color={errors[field] ? colors.error : colors.primary} style={styles.inputIcon} />
        <TextInput
          style={[styles.input, multiline && styles.textarea, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}
          value={formData[field]}
          onChangeText={(value) => handleInputChange(field, value)}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          multiline={multiline}
          numberOfLines={multiline ? 4 : 1}
          keyboardType={keyboardType}
          editable={!loading}
          maxLength={multiline ? 500 : undefined}
        />
        {multiline && (
          <Text style={[styles.charCount, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
            {formData[field]?.length || 0}/500
          </Text>
        )}
      </View>
      {errors[field] && (
        <View style={[styles.errorHint, { backgroundColor: `${colors.warning}20` }]}>
          <Icon name="lightbulb" size={12} color={colors.warning} />
          <Text style={[styles.errorHintText, { color: colors.warning, fontFamily: 'Orbitron-Regular' }]}>
            {field === 'name' ? 'Enter client\'s full name' :
             field === 'email' ? 'Format: name@example.com' :
             field === 'phone' ? 'Format: 0722 222257' :
             field === 'notes' ? 'Keep notes concise' : 'Check input format'}
          </Text>
        </View>
      )}
    </View>
  );

  if (loading && isSubmitting) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
        <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
          <View style={styles.headerContent}>
            <View style={[styles.backButton, { backgroundColor: `${colors.text}10` }]} />
            <ShimmerLine width={150} height={20} borderRadius={4} colors={colors} />
            <View style={{ width: 32 }} />
          </View>
        </View>
        <View style={styles.scrollContent}>
          <View style={styles.formContainer}>
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <View key={i} style={styles.formGroup}>
                <ShimmerLine width={100} height={12} borderRadius={4} colors={colors} style={{ marginBottom: 8 }} />
                <ShimmerLine width="100%" height={48} borderRadius={8} colors={colors} />
              </View>
            ))}
          </View>
          <View style={styles.actionsContainer}>
            <ShimmerLine width="100%" height={48} borderRadius={8} colors={colors} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      
      {/* Network Alert */}
      {renderNetworkAlert()}
      
      {/* Custom Alerts */}
      <View style={styles.alertsContainer}>
        {alerts.map(renderCustomAlert)}
      </View>
      
      {renderHeader()}
      
      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <ScrollView 
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Form Fields */}
          <View style={styles.formContainer}>
            {renderFormField(
              'Full Name',
              'name',
              'user',
              'Enter client full name',
              true
            )}
            
            {renderFormField(
              'Email Address',
              'email',
              'envelope',
              'client@example.com',
              false,
              false,
              'email-address'
            )}
            
            {renderFormField(
              'Phone Number',
              'phone',
              'phone',
              '0722 222257',
              false,
              false,
              'phone-pad'
            )}
            
            {renderFormField(
              'Company Name',
              'company',
              'building',
              'Company name',
              false
            )}
            
            {renderFormField(
              'Address',
              'address',
              'location-dot',
              'Street, City, Postal Code',
              false,
              true
            )}
            
            {renderFormField(
              'Notes',
              'notes',
              'sticky-note',
              'Additional notes about this client',
              false,
              true
            )}
          </View>

          {/* Form Actions */}
          <View style={styles.actionsContainer}>
            <TouchableOpacity
              style={[
                styles.submitButton, 
                { backgroundColor: isDark ? '#FFFFFF' : '#1F2937' },
                (!isConnected || loading) && styles.submitButtonDisabled
              ]}
              onPress={handleSubmit}
              disabled={loading}
            >
              {loading ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="small" color={isDark ? '#1F2937' : '#FFFFFF'} />
                  <Text style={[styles.loadingText, { color: isDark ? '#1F2937' : '#FFFFFF', fontFamily: 'Orbitron-Medium' }]}>Adding Client...</Text>
                </View>
              ) : (
                <>
                  <Icon name="user-plus" size={16} color={isDark ? '#1F2937' : '#FFFFFF'} style={styles.buttonIcon} />
                  <Text style={[styles.submitButtonText, { color: isDark ? '#1F2937' : '#FFFFFF', fontFamily: 'Orbitron-Bold' }]}>
                    Add Client
                  </Text>
                </>
              )}
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => {
                if (formData.name || formData.email || formData.phone) {
                  showConfirm(
                    'Discard Changes?',
                    'You have unsaved changes. Are you sure you want to leave?',
                    'warning',
                    () => router.back(),
                    () => {}
                  );
                } else {
                  router.back();
                }
              }}
              disabled={loading}
            >
              <Text style={[styles.cancelButtonText, { color: colors.textMuted, fontFamily: 'Orbitron-Medium' }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      
      {/* Confirm Modal */}
      {renderConfirmModal()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  keyboardAvoid: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
    paddingTop: 16,
    paddingHorizontal: 16,
  },
  // Network Alert Styles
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
  // Custom Alerts
  alertsContainer: {
    position: 'absolute',
    top: 100,
    left: 16,
    right: 16,
    zIndex: 1000,
    gap: 8,
  },
  customAlert: {
    borderRadius: 7,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  customAlertIcon: {
    width: 32,
    height: 32,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  customAlertText: {
    flex: 1,
  },
  customAlertTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 2,
  },
  customAlertMessage: {
    fontSize: 11,
    lineHeight: 14,
  },
  customAlertClose: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalContent: {
    borderRadius: 12,
    width: '100%',
    maxWidth: 340,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
  },
  modalIcon: {
    width: 64,
    height: 64,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  modalBody: {
    padding: 20,
    borderBottomWidth: 1,
  },
  modalMessage: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  modalActions: {
    flexDirection: 'row',
    padding: 16,
    gap: 10,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelButton: {
    borderWidth: 1,
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
  },
  modalConfirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  // Header Styles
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
  // Form Container
  formContainer: {
    gap: 20,
  },
  formGroup: {
    gap: 6,
  },
  labelContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
  },
  requiredStar: {
    color: '#ef4444',
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  errorText: {
    fontSize: 11,
    fontWeight: '500',
  },
  inputContainer: {
    borderRadius: 7,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 46,
    position: 'relative',
  },
  inputError: {
    borderColor: '#ef4444',
  },
  inputIcon: {
    position: 'absolute',
    left: 12,
    top: 14,
    zIndex: 1,
  },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 12,
    minHeight: 46,
    paddingLeft: 36,
  },
  textarea: {
    minHeight: 100,
    textAlignVertical: 'top',
    paddingTop: 12,
    paddingBottom: 24,
  },
  charCount: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    fontSize: 10,
  },
  errorHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    marginTop: 4,
  },
  errorHintText: {
    fontSize: 10,
    flex: 1,
  },
  // Actions Container
  actionsContainer: {
    marginTop: 30,
    gap: 10,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 7,
    gap: 8,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: '500',
  },
  buttonIcon: {
    opacity: 0.9,
  },
  submitButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  cancelButton: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: '500',
  },
});