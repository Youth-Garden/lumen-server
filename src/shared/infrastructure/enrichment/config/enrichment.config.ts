export interface ImageProviderConfig {
  name: string;
  enabled: boolean;
  apiKey?: string;
  timeoutMs: number;
}

export interface EnrichmentConfig {
  imageProviders: {
    pixabay: ImageProviderConfig;
    unsplash: ImageProviderConfig;
    pexels: ImageProviderConfig;
    wikimedia: ImageProviderConfig;
    wikipedia: ImageProviderConfig;
  };
}

export const DEFAULT_ENRICHMENT_CONFIG: EnrichmentConfig = {
  imageProviders: {
    pixabay: {
      name: 'Pixabay',
      enabled: Boolean(process.env.PIXABAY_API_KEY),
      apiKey: process.env.PIXABAY_API_KEY || '',
      timeoutMs: 4000,
    },
    unsplash: {
      name: 'Unsplash',
      enabled: Boolean(
        process.env.UNSPLASH_ACCESS_KEY || process.env.UNSPLASH_CLIENT_ID,
      ),
      apiKey:
        process.env.UNSPLASH_ACCESS_KEY || process.env.UNSPLASH_CLIENT_ID || '',
      timeoutMs: 3500,
    },
    pexels: {
      name: 'Pexels',
      enabled: Boolean(process.env.PEXELS_API_KEY),
      apiKey: process.env.PEXELS_API_KEY || '',
      timeoutMs: 3500,
    },
    wikimedia: {
      name: 'Wikimedia Commons',
      enabled: true,
      timeoutMs: 3500,
    },
    wikipedia: {
      name: 'Wikipedia PageImages',
      enabled: true,
      timeoutMs: 3500,
    },
  },
};
