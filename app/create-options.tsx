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
  Animated,
} from 'react-native';
import { useRouter } from 'expo-router';
import Icon from 'react-native-vector-icons/FontAwesome6';
import BottomNav from './components/BottomNav';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from './contexts/ThemeContext';

export default function CreateOptionsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const { colors, isDark } = useTheme();

  // Network state
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);
  const [networkAlertType, setNetworkAlertType] = useState<'error' | 'success'>('error');
  const networkAlertAnim = useRef(new Animated.Value(0)).current;

  const options = [
    {
      id: 'invoice',
      title: 'Create Invoice',
      description: 'Generate a new invoice for your client',
      icon: 'file-invoice-dollar',
      color: colors.primary,
      bgColor: `${colors.primary}15`,
      path: '/create-invoice',
    },
    {
      id: 'quotation',
      title: 'Create Quotation',
      description: 'Prepare a quotation for potential clients',
      icon: 'quote-right',
      color: '#4ea8de',
      bgColor: 'rgba(78, 168, 222, 0.15)',
      path: '/create-quotation',
    },
    {
      id: 'client',
      title: 'Add Client',
      description: 'Add a new client to your database',
      icon: 'user-plus',
      color: colors.success,
      bgColor: `${colors.success}15`,
      path: '/add-client',
    },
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

  const handleOptionPress = (path: string, requiresConnection: boolean = true) => {
    if (requiresConnection && !isConnected) {
      showNetworkMessage('error');
      return;
    }
    router.push(path);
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
          Create New
        </Text>
        <View style={{ width: 36 }} />
      </View>
    </View>
  );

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
        <View style={styles.welcomeSection}>
          <Text style={[styles.welcomeText, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>
            What would you like to create?
          </Text>
          <Text style={[styles.subtitle, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
            Select an option to get started
          </Text>
        </View>

        <View style={styles.optionsGrid}>
          {options.map((option) => {
            const requiresConnection = option.id !== 'client';
            const isDisabled = requiresConnection && !isConnected;
            
            return (
              <TouchableOpacity
                key={option.id}
                style={[
                  styles.optionCard, 
                  { backgroundColor: colors.card, borderColor: colors.border },
                  isDisabled && styles.optionCardDisabled
                ]}
                onPress={() => handleOptionPress(option.path, requiresConnection)}
                activeOpacity={0.7}
                disabled={isDisabled}
              >
                <View style={[styles.optionIcon, { backgroundColor: option.bgColor }]}>
                  <Icon 
                    name={option.icon as any} 
                    size={28} 
                    color={isDisabled ? colors.textMuted : option.color} 
                  />
                </View>
                <View style={styles.optionInfo}>
                  <Text style={[styles.optionTitle, { color: colors.text, fontFamily: 'Orbitron-SemiBold' }]}>
                    {option.title}
                  </Text>
                  <Text style={[styles.optionDescription, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
                    {option.description}
                  </Text>
                </View>
                <Icon 
                  name="chevron-right" 
                  size={16} 
                  color={colors.textMuted} 
                />
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Tips Section */}
        <View style={[styles.tipsSection, { backgroundColor: colors.cardSecondary, borderColor: colors.border }]}>
          <View style={styles.tipsHeader}>
            <Icon name="lightbulb" size={16} color={colors.warning} />
            <Text style={[styles.tipsTitle, { color: colors.text, fontFamily: 'Orbitron-SemiBold' }]}>
              Quick Tips
            </Text>
          </View>
          
          <View style={styles.tipsContent}>
            <View style={styles.tipItem}>
              <Icon name="check-circle" size={14} color={colors.success} style={styles.tipIcon} />
              <Text style={[styles.tipText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
                Save frequently used items as templates
              </Text>
            </View>
            <View style={styles.tipItem}>
              <Icon name="check-circle" size={14} color={colors.success} style={styles.tipIcon} />
              <Text style={[styles.tipText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
                Use client profiles for faster invoice creation
              </Text>
            </View>
            <View style={styles.tipItem}>
              <Icon name="check-circle" size={14} color={colors.success} style={styles.tipIcon} />
              <Text style={[styles.tipText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
                Convert accepted quotations to invoices instantly
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
      
      <BottomNav />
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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 90,
  },
  welcomeSection: {
    marginBottom: 24,
  },
  welcomeText: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
  },
  optionsGrid: {
    gap: 14,
    marginBottom: 24,
  },
  optionCard: {
    borderRadius: 7,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
  },
  optionCardDisabled: {
    opacity: 0.6,
  },
  optionIcon: {
    width: 56,
    height: 56,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionInfo: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  optionDescription: {
    fontSize: 13,
  },
  tipsSection: {
    borderRadius: 7,
    borderWidth: 1,
    padding: 14,
  },
  tipsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  tipsTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  tipsContent: {
    gap: 12,
  },
  tipItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  tipIcon: {
    marginTop: 2,
  },
  tipText: {
    fontSize: 13,
    flex: 1,
    lineHeight: 18,
  },
});