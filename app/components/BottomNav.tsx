import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname, useRouter } from 'expo-router';
import Icon from 'react-native-vector-icons/FontAwesome6';
import { useTheme } from '../contexts/ThemeContext';

const { width } = Dimensions.get('window');

export default function BottomNav() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();

  const isActive = (path: string) => pathname === path;

  const navItems = [
    { id: 'home', label: 'Home', icon: 'house', path: '/' },
    { id: 'invoices', label: 'Invoices', icon: 'file-invoice', path: '/invoices' },
    { id: 'create', label: 'Create', icon: 'plus', path: null, isFAB: true },
    { id: 'quotations', label: 'Quotes', icon: 'quote-right', path: '/quotations' },
    { id: 'more', label: 'More', icon: 'bars', path: '/more' },
  ];

  const handleNavigation = (item: any) => {
    if (item.path && !item.isFAB) {
      if (item.path === '/') {
        router.replace('/');
      } else {
        router.push(item.path);
      }
    } else if (item.isFAB) {
      router.push('/create-options');
    }
  };

  const isSmallScreen = width < 375;
  const containerWidth = isSmallScreen ? width - 24 : width - 32;
  const itemWidth = containerWidth / 5;

  return (
    <View style={[styles.fixedContainer, { bottom: insets.bottom + 5 }]}>
      <View style={[styles.container, { width: containerWidth, backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.navWrapper}>
          {navItems.map((item) => {
            if (item.isFAB) {
              return (
                <View key={item.id} style={[styles.fabContainer, { width: itemWidth }]}>
                  <TouchableOpacity
                    style={[
                      styles.fabButton,
                      isSmallScreen && styles.fabButtonSmall,
                      { backgroundColor: colors.text, borderColor: colors.border }
                    ]}
                    onPress={() => handleNavigation(item)}
                    activeOpacity={0.8}
                  >
                    <Icon name="plus" size={isSmallScreen ? 28 : 32} color={colors.background} />
                  </TouchableOpacity>
                </View>
              );
            }

            const active = isActive(item.path || '');
            
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.navItem, { width: itemWidth }]}
                onPress={() => handleNavigation(item)}
                activeOpacity={0.7}
              >
                <Icon 
                  name={item.icon} 
                  size={20} 
                  color={active ? colors.text : colors.textMuted} 
                  style={styles.navIcon} 
                />
                <Text 
                  style={[
                    styles.navLabel, 
                    { color: active ? colors.text : colors.textMuted }
                  ]} 
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fixedContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  container: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 4,
    paddingHorizontal: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 10,
  },
  navWrapper: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 40,
  },
  fabContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginTop: -20,
    zIndex: 10,
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 40,
    borderRadius: 12,
    paddingHorizontal: 4,
  },
  navIcon: {
    marginBottom: 2,
  },
  navLabel: {
    fontSize: 10,
    fontWeight: '500',
    textAlign: 'center',
  },
  fabButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 15,
    borderWidth: 2,
    marginTop: -20,
    overflow: 'visible',
  },
  fabButtonSmall: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginTop: -16,
  },
});