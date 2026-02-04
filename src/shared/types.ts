// Shared types between main and renderer processes

export interface Tab {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  isLoading: boolean;
  isActive: boolean;
}

export interface SearchResult {
  title: string;
  url: string;
  snippet?: string;
}

export interface SearchConvertResult extends SearchResult {
  sur?: unknown;
  error?: string;
  loading?: boolean;
  progress?: number;
  metrics?: {
    originalBytes: number;
    slimBytes: number;
    processingMs: number;
    compressionRatio: number;
    tokensSaved: number;
  };
}

export interface SessionStats {
  pageCount: number;
  tokensSaved: number;
  costSaved: number;
}

export interface ConversionMetrics {
  originalBytes: number;
  slimBytes: number;
  compressionRatio: number;
  tokensSaved: number;
  processingMs: number;
}

export type ProxyStatus = 'online' | 'offline' | 'checking';

export type SURLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export const LEVEL_NAMES: Record<SURLevel, string> = {
  0: 'CAPS',
  1: 'META',
  2: 'NAV',
  3: 'INDEX',
  4: 'SUMMARY',
  5: 'CONTENT',
  6: 'STRUCT',
  7: 'STRUCT_FULL',
  8: 'MEDIA_META',
  9: 'MEDIA_DESC',
};

export const LEVEL_COLORS: Record<SURLevel, string> = {
  0: 'green',
  1: 'green',
  2: 'green',
  3: 'blue',
  4: 'blue',
  5: 'blue',
  6: 'purple',
  7: 'purple',
  8: 'orange',
  9: 'orange',
};
