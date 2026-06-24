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
  Linking,
  Animated,
} from 'react-native';
import { useRouter } from 'expo-router';
import Icon from 'react-native-vector-icons/FontAwesome6';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from './contexts/ThemeContext';

export default function AboutAppScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const { colors, isDark } = useTheme();

  // Network state
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [showNetworkAlert, setShowNetworkAlert] = useState(false);
  const [networkAlertType, setNetworkAlertType] = useState<'error' | 'success'>('error');
  const networkAlertAnim = useRef(new Animated.Value(0)).current;

  const techStack = [
    { name: 'React Native Expo', icon: 'react', color: '#61DAFB' },
    { name: 'TypeScript', icon: 'code', color: '#3178C6' },
    { name: 'Supabase', icon: 'database', color: '#3FCF8E' },
    { name: 'PostgreSQL', icon: 'server', color: '#336791' },
  ];

  const features = [
    'Invoice Creation & Management',
    'Quotation System',
    'PDF Generation',
    'Real-time Database Sync',
    'Client Management',
    'Business Analytics',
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

  const openWebsite = () => {
    if (!isConnected) {
      showNetworkMessage('error');
      return;
    }
    Linking.openURL('https://aksagensetservices.co.ke');
  };

  const openWhatsApp = () => {
    const phoneNumber = '+254773743248';
    const url = `https://wa.me/${phoneNumber.replace('+', '')}`;
    Linking.openURL(url);
  };

  const contactDeveloper = () => {
    openWhatsApp();
  };

  const renderHeader = () => (
    <View style={[styles.header, isSmallScreen && styles.headerSmall, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
      <View style={[styles.headerContent, isSmallScreen && styles.headerContentSmall]}>
        <TouchableOpacity 
          style={[styles.backButton, { backgroundColor: `${colors.primary}20` }]}
          onPress={() => router.back()}
        >
          <Icon name="chevron-left" size={20} color={colors.primary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isSmallScreen && styles.headerTitleSmall, { color: colors.text }]}>About</Text>
        <TouchableOpacity style={[styles.settingsButton, { backgroundColor: colors.cardSecondary }]}>
          <Icon name="circle-info" size={20} color={colors.textMuted} />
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

  const renderHeroSection = () => (
    <View style={styles.heroSection}>
      <View style={[styles.heroCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.appLogoContainer}>
          <View style={[styles.appLogo, { backgroundColor: colors.primary }]}>
            <Icon name="bolt" size={40} color="#000000" />
          </View>
        </View>
        
        <View style={styles.appInfo}>
          <Text style={[styles.appName, { color: colors.text }]}>InvoicePro</Text>
          <Text style={[styles.appVersion, { color: colors.primary }]}>Version 1.0.0</Text>
          <Text style={[styles.appTagline, { color: colors.textMuted }]}>
            Professional Invoicing & Quotation Management
          </Text>
        </View>
      </View>
    </View>
  );

  const renderDeveloperSection = () => (
    <View style={styles.developerSection}>
      <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>Developer</Text>
      <View style={[styles.developerCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.developerAvatar, { backgroundColor: `${colors.primary}20` }]}>
          <Icon name="user-graduate" size={32} color={colors.primary} />
        </View>
        <View style={styles.developerInfo}>
          <Text style={[styles.developerName, { color: colors.text }]}>Simon Ngugi Kagiri</Text>
          <Text style={[styles.developerTitle, { color: colors.primary }]}>Full Stack Developer</Text>
          
          <View style={styles.developerDetails}>
            <View style={styles.detailItem}>
              <Icon name="university" size={12} color={colors.info} />
              <Text style={[styles.detailText, { color: colors.textMuted }]}>KCA University - IT Student</Text>
            </View>
            <View style={styles.detailItem}>
              <Icon name="location-dot" size={12} color={colors.warning} />
              <Text style={[styles.detailText, { color: colors.textMuted }]}>Nairobi, Kenya</Text>
            </View>
          </View>
          
          <TouchableOpacity 
            style={[styles.contactButton, { backgroundColor: `${colors.success}20`, borderColor: `${colors.success}40` }]}
            onPress={contactDeveloper}
          >
            <Icon name="whatsapp" size={16} color={colors.success} />
            <Text style={[styles.contactButtonText, { color: colors.success }]}>Connect on WhatsApp</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  const renderTechStack = () => (
    <View style={styles.techSection}>
      <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>Built With</Text>
      <View style={styles.techGrid}>
        {techStack.map((tech, index) => (
          <View key={index} style={[styles.techCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.techIconContainer, { backgroundColor: `${tech.color}15` }]}>
              <Icon name={tech.icon as any} size={22} color={tech.color} />
            </View>
            <Text style={[styles.techName, { color: colors.text }]}>{tech.name}</Text>
          </View>
        ))}
      </View>
    </View>
  );

  const renderFeatures = () => (
    <View style={styles.featuresSection}>
      <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>Features</Text>
      <View style={styles.featuresGrid}>
        {features.map((feature, index) => (
          <View key={index} style={[styles.featureCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.featureIcon, { backgroundColor: `${colors.success}20` }]}>
              <Icon name="check" size={12} color={colors.success} />
            </View>
            <Text style={[styles.featureText, { color: colors.text }]}>{feature}</Text>
          </View>
        ))}
      </View>
    </View>
  );

  const renderFooter = () => (
    <View style={styles.footerSection}>
      <View style={[styles.companyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.companyName, { color: colors.text }]}>Aksa Genset Services</Text>
        <Text style={[styles.companyDescription, { color: colors.textMuted }]}>
          Professional power solutions and maintenance services based in Nairobi, Kenya.
        </Text>
        
        <TouchableOpacity 
          style={[styles.websiteButton, { backgroundColor: `${colors.primary}20` }]}
          onPress={openWebsite}
        >
          <Icon name="globe" size={16} color={colors.primary} />
          <Text style={[styles.websiteText, { color: colors.primary }]}>Visit Website</Text>
          <Icon name="arrow-right" size={12} color={colors.primary} />
        </TouchableOpacity>
        
        <View style={styles.contactInfo}>
          <View style={styles.contactItem}>
            <Icon name="phone" size={12} color={colors.textMuted} />
            <Text style={[styles.contactText, { color: colors.textMuted }]}>0722 222257</Text>
          </View>
          <View style={styles.contactItem}>
            <Icon name="envelope" size={12} color={colors.textMuted} />
            <Text style={[styles.contactText, { color: colors.textMuted }]}>info@aksagensetservices.co.ke</Text>
          </View>
        </View>
      </View>
      
      <View style={styles.copyrightSection}>
        <Text style={[styles.copyrightText, { color: colors.textMuted }]}>
          © 2024-2026 InvoicePro. All rights reserved.
        </Text>
        <Text style={[styles.developedBy, { color: colors.textMuted }]}>
          Developed with <Icon name="heart" size={10} color={colors.error} /> by Simon Ngugi Kagiri
        </Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      
      {renderNetworkAlert()}
      {renderHeader()}
      
      <ScrollView 
        showsVerticalScrollIndicator={false}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        {renderHeroSection()}
        {renderDeveloperSection()}
        {renderTechStack()}
        {renderFeatures()}
        {renderFooter()}
      </ScrollView>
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
    alignSelf: 'flex-start',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 8,
    marginLeft: 20,
    gap: 4,
  },
  offlineBadgeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  // Header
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
  settingsButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Hero Section
  heroSection: {
    paddingHorizontal: 20,
    marginTop: 20,
    marginBottom: 20,
  },
  heroCard: {
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
  },
  appLogoContainer: {
    marginBottom: 16,
  },
  appLogo: {
    width: 80,
    height: 80,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  appInfo: {
    alignItems: 'center',
  },
  appName: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 4,
  },
  appVersion: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
  },
  appTagline: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  // Developer Section
  developerSection: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  developerCard: {
    borderRadius: 16,
    padding: 20,
    flexDirection: 'row',
    borderWidth: 1,
  },
  developerAvatar: {
    width: 70,
    height: 70,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  developerInfo: {
    flex: 1,
  },
  developerName: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 2,
  },
  developerTitle: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 12,
  },
  developerDetails: {
    gap: 6,
    marginBottom: 12,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailText: {
    fontSize: 12,
    flex: 1,
  },
  contactButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  contactButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  // Tech Stack
  techSection: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  techGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  techCard: {
    flex: 1,
    minWidth: '47%',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
  },
  techIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  techName: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
  // Features
  featuresSection: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  featuresGrid: {
    gap: 10,
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
  },
  featureIcon: {
    width: 24,
    height: 24,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  featureText: {
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  // Footer
  footerSection: {
    paddingHorizontal: 20,
    marginBottom: 30,
  },
  companyCard: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
  },
  companyName: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  companyDescription: {
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 16,
  },
  websiteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  websiteText: {
    fontSize: 14,
    fontWeight: '500',
  },
  contactInfo: {
    gap: 8,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  contactText: {
    fontSize: 12,
  },
  copyrightSection: {
    alignItems: 'center',
    paddingTop: 20,
  },
  copyrightText: {
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 8,
  },
  developedBy: {
    fontSize: 11,
    textAlign: 'center',
  },
});