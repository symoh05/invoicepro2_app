import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Image,
  Linking,
  Alert,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/FontAwesome6';
import { useTheme } from './contexts/ThemeContext';

// Light theme shadow - only for outer containers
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

export default function AboutScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const whatsappNumber = '0773743248';
  const email = 'sngugi175@gmail.com';

  const handleWhatsApp = () => {
    Linking.openURL(`whatsapp://send?phone=${whatsappNumber}`).catch(() => {
      Alert.alert('Error', 'WhatsApp is not installed on your device');
    });
  };

  const handleEmail = () => {
    Linking.openURL(`mailto:${email}`);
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
        <Text style={[styles.headerTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>About</Text>
        <View style={{ width: 36 }} />
      </View>
    </View>
  );

  // Technology items with icons
  const techItems = [
    { name: 'React Native', icon: 'react', iconColor: '#61DAFB' },
    { name: 'Expo', icon: 'expo', iconColor: '#000020' },
    { name: 'Supabase', icon: 'database', iconColor: '#3ECF8E' },
    { name: 'TypeScript', icon: 'code', iconColor: '#3178C6' },
    { name: 'AsyncStorage', icon: 'database', iconColor: '#FFCA28' },
    { name: 'Expo Router', icon: 'route', iconColor: '#4630EB' },
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />
      
      {renderHeader()}
      
      <ScrollView 
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 20 }]}
      >
        {/* Logo and App Info - Left aligned - NO SHADOW */}
        <View style={styles.logoSection}>
          <View style={[styles.logoContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Image 
              source={require('../assets/images/logo1.png')} 
              style={styles.logo}
              resizeMode="contain"
            />
          </View>
          <View style={styles.appInfo}>
            <Text style={[styles.appName, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>InvoicePro</Text>
            <Text style={[styles.appVersion, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Version 2.4.0</Text>
          </View>
        </View>

        {/* Description Section - WITH SHADOW */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
          <Text style={[styles.cardTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>About App</Text>
          <Text style={[styles.description, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
            InvoicePro is a professional invoicing application built with React Native and Supabase. 
            It helps businesses create, manage, and track invoices and quotations efficiently.
          </Text>
        </View>

        {/* Features Section - WITH SHADOW */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
          <Text style={[styles.cardTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Features</Text>
          <View style={styles.featureList}>
            <View style={styles.featureItem}>
              <View style={[styles.featureIcon, { backgroundColor: `${colors.primary}15` }]}>
                <Icon name="file-invoice" size={14} color={colors.primary} />
              </View>
              <Text style={[styles.featureText, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>Create & Manage Invoices</Text>
            </View>
            <View style={styles.featureItem}>
              <View style={[styles.featureIcon, { backgroundColor: `${colors.primary}15` }]}>
                <Icon name="quote-right" size={14} color={colors.primary} />
              </View>
              <Text style={[styles.featureText, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>Create & Manage Quotations</Text>
            </View>
            <View style={styles.featureItem}>
              <View style={[styles.featureIcon, { backgroundColor: `${colors.primary}15` }]}>
                <Icon name="users" size={14} color={colors.primary} />
              </View>
              <Text style={[styles.featureText, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>Client Management</Text>
            </View>
            <View style={styles.featureItem}>
              <View style={[styles.featureIcon, { backgroundColor: `${colors.primary}15` }]}>
                <Icon name="file-pdf" size={14} color={colors.primary} />
              </View>
              <Text style={[styles.featureText, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>PDF Export & Sharing</Text>
            </View>
            <View style={styles.featureItem}>
              <View style={[styles.featureIcon, { backgroundColor: `${colors.primary}15` }]}>
                <Icon name="moon" size={14} color={colors.primary} />
              </View>
              <Text style={[styles.featureText, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>Dark/Light Mode Support</Text>
            </View>
            <View style={styles.featureItem}>
              <View style={[styles.featureIcon, { backgroundColor: `${colors.primary}15` }]}>
                <Icon name="cloud-upload-alt" size={14} color={colors.primary} />
              </View>
              <Text style={[styles.featureText, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>Cloud Sync with Supabase</Text>
            </View>
            <View style={styles.featureItem}>
              <View style={[styles.featureIcon, { backgroundColor: `${colors.primary}15` }]}>
                <Icon name="wifi" size={14} color={colors.primary} />
              </View>
              <Text style={[styles.featureText, { color: colors.text, fontFamily: 'Orbitron-Regular' }]}>Offline Support with Caching</Text>
            </View>
          </View>
        </View>

        {/* Tech Stack Section - WITH SHADOW */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
          <Text style={[styles.cardTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Tech Stack</Text>
          <View style={styles.techStack}>
            {techItems.map((tech, index) => (
              <View key={index} style={[styles.techItem, { backgroundColor: `${colors.text}10`, borderColor: colors.border }]}>
                <Icon name={tech.icon as any} size={14} color={tech.iconColor} style={styles.techIcon} />
                <Text style={[styles.techText, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>{tech.name}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Developer Section - WITH SHADOW */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, !isDark && lightShadow]}>
          <Text style={[styles.cardTitle, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Developer</Text>
          <View style={styles.developerInfo}>
            <View style={[styles.developerAvatar, { backgroundColor: `${colors.primary}20` }]}>
              <Text style={[styles.developerAvatarText, { color: colors.primary, fontFamily: 'Orbitron-Bold' }]}>SN</Text>
            </View>
            <View style={styles.developerDetails}>
              <Text style={[styles.developerName, { color: colors.text, fontFamily: 'Orbitron-Bold' }]}>Simon Ngugi</Text>
              <Text style={[styles.developerRole, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Full Stack Developer</Text>
            </View>
          </View>
          
          <View style={styles.contactSection}>
            <TouchableOpacity style={styles.contactButton} onPress={handleWhatsApp}>
              <View style={[styles.contactIcon, { backgroundColor: `${colors.success}15` }]}>
                <Icon name="whatsapp" size={18} color={colors.success} />
              </View>
              <View style={styles.contactInfo}>
                <Text style={[styles.contactLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>WhatsApp</Text>
                <Text style={[styles.contactValue, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>{whatsappNumber}</Text>
              </View>
              <Icon name="chevron-right" size={14} color={colors.textMuted} />
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.contactButton} onPress={handleEmail}>
              <View style={[styles.contactIcon, { backgroundColor: `${colors.primary}15` }]}>
                <Icon name="envelope" size={18} color={colors.primary} />
              </View>
              <View style={styles.contactInfo}>
                <Text style={[styles.contactLabel, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>Email</Text>
                <Text style={[styles.contactValue, { color: colors.text, fontFamily: 'Orbitron-Medium' }]}>{email}</Text>
              </View>
              <Icon name="chevron-right" size={14} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Footer Section - NO SHADOW */}
        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
            © 2025 InvoicePro. All rights reserved.
          </Text>
          <Text style={[styles.footerSubtext, { color: colors.textMuted, fontFamily: 'Orbitron-Regular' }]}>
            Made with ❤️ by Simon Ngugi
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
  scrollContent: {
    paddingTop: 20,
    paddingHorizontal: 16,
  },
  logoSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
    gap: 16,
  },
  logoContainer: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  logo: {
    width: 55,
    height: 55,
  },
  appInfo: {
    flex: 1,
  },
  appName: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 4,
  },
  appVersion: {
    fontSize: 12,
  },
  card: {
    borderRadius: 7,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
  description: {
    fontSize: 13,
    lineHeight: 20,
  },
  featureList: {
    gap: 12,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  featureIcon: {
    width: 28,
    height: 28,
    borderRadius: 7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  featureText: {
    fontSize: 13,
    flex: 1,
  },
  techStack: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  techItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 7,
    borderWidth: 0.5,
    gap: 6,
  },
  techIcon: {
    marginRight: 4,
  },
  techText: {
    fontSize: 12,
    fontWeight: '500',
  },
  developerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  developerAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  developerAvatarText: {
    fontSize: 22,
    fontWeight: '700',
  },
  developerDetails: {
    flex: 1,
  },
  developerName: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 2,
  },
  developerRole: {
    fontSize: 12,
  },
  contactSection: {
    gap: 10,
  },
  contactButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  contactIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  contactInfo: {
    flex: 1,
  },
  contactLabel: {
    fontSize: 11,
    marginBottom: 2,
  },
  contactValue: {
    fontSize: 13,
    fontWeight: '500',
  },
  footer: {
    alignItems: 'center',
    paddingTop: 16,
    paddingBottom: 20,
  },
  footerText: {
    fontSize: 11,
    marginBottom: 4,
  },
  footerSubtext: {
    fontSize: 10,
  },
});