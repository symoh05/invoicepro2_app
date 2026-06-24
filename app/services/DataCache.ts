// services/DataCache.ts
import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHE_KEYS = {
  INVOICES: '@cache:invoices',
  QUOTATIONS: '@cache:quotations',
};

// SINGLETON - persists across component remounts
class DataCache {
  private static instance: DataCache;
  private invoices: any[] = [];
  private quotations: any[] = [];
  private isInitialized = false;
  private isFetching = false;

  static getInstance() {
    if (!DataCache.instance) {
      DataCache.instance = new DataCache();
    }
    return DataCache.instance;
  }

  getData() {
    return { invoices: this.invoices, quotations: this.quotations, hasData: this.isInitialized };
  }

  async loadFromCache() {
    try {
      const [invoicesCache, quotationsCache] = await AsyncStorage.multiGet([
        CACHE_KEYS.INVOICES,
        CACHE_KEYS.QUOTATIONS,
      ]);
      
      if (invoicesCache[1]) this.invoices = JSON.parse(invoicesCache[1]);
      if (quotationsCache[1]) this.quotations = JSON.parse(quotationsCache[1]);
      
      this.isInitialized = true;
      return this.invoices.length > 0 || this.quotations.length > 0;
    } catch (error) {
      console.error('Error loading cache:', error);
      return false;
    }
  }

  async saveToCache(invoices: any[], quotations: any[]) {
    try {
      await AsyncStorage.multiSet([
        [CACHE_KEYS.INVOICES, JSON.stringify(invoices)],
        [CACHE_KEYS.QUOTATIONS, JSON.stringify(quotations)],
      ]);
      this.invoices = invoices;
      this.quotations = quotations;
    } catch (error) {
      console.error('Error saving cache:', error);
    }
  }

  async silentFetch(supabaseUrl: string, supabaseKey: string) {
    if (this.isFetching) return;
    
    this.isFetching = true;
    try {
      const [invoicesRes, quotationsRes] = await Promise.all([
        fetch(`${supabaseUrl}/rest/v1/invoices?select=*&order=created_at.desc&limit=100`, {
          headers: { 'apikey': supabaseKey, 'Authorization': `Bearer ${supabaseKey}` },
        }),
        fetch(`${supabaseUrl}/rest/v1/quotations?select=*&order=created_at.desc&limit=100`, {
          headers: { 'apikey': supabaseKey, 'Authorization': `Bearer ${supabaseKey}` },
        })
      ]);
      
      if (invoicesRes.ok && quotationsRes.ok) {
        const newInvoices = await invoicesRes.json();
        const newQuotations = await quotationsRes.json();
        await this.saveToCache(newInvoices || [], newQuotations || []);
        console.log('✅ Background sync complete');
      }
    } catch (error) {
      console.error('Background fetch error:', error);
    } finally {
      this.isFetching = false;
    }
  }
}

export default DataCache.getInstance();