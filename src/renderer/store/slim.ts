/**
 * SLIM Store - Zustand store for SUR/SLIM conversion state
 *
 * Manages conversion results, loading state, and level selection.
 *
 * @module renderer/store/slim
 */

import { create } from 'zustand';

export interface ConversionMetrics {
  originalBytes: number;
  surBytes: number;
  processingMs: number;
  compressionRatio: number;
}

export interface ConversionResult {
  success: boolean;
  data?: {
    sur: unknown;
    metrics: ConversionMetrics;
  };
  error?: string;
}

export interface HealthStatus {
  online: boolean;
  latencyMs: number;
  version?: string;
  error?: string;
}

interface SlimState {
  // Current result
  result: ConversionResult | null;
  isConverting: boolean;
  error: string | null;

  // Settings
  level: number;

  // Proxy health
  proxyHealth: HealthStatus | null;

  // Session stats
  sessionStats: {
    pageCount: number;
    totalOriginalBytes: number;
    totalSurBytes: number;
    totalSaved: number;
  };

  // Actions
  setLevel: (level: number) => void;
  setResult: (result: ConversionResult | null) => void;
  setConverting: (isConverting: boolean) => void;
  setError: (error: string | null) => void;
  setProxyHealth: (health: HealthStatus) => void;

  // Async actions
  convert: (tabId: string) => Promise<void>;
  convertUrl: (url: string) => Promise<void>;
  checkHealth: () => Promise<void>;

  // Reset
  reset: () => void;
}

export const useSlimStore = create<SlimState>((set, get) => ({
  result: null,
  isConverting: false,
  error: null,
  level: 5,
  proxyHealth: null,
  sessionStats: {
    pageCount: 0,
    totalOriginalBytes: 0,
    totalSurBytes: 0,
    totalSaved: 0,
  },

  setLevel: (level) => set({ level }),
  setResult: (result) => set({ result }),
  setConverting: (isConverting) => set({ isConverting }),
  setError: (error) => set({ error }),
  setProxyHealth: (proxyHealth) => set({ proxyHealth }),

  convert: async (tabId) => {
    const { level } = get();

    set({ isConverting: true, error: null });

    try {
      const result = await window.surBrowser.convertToSUR(tabId, level);

      set({ result, isConverting: false });

      // Update session stats
      if (result.success && result.data) {
        set((state) => ({
          sessionStats: {
            pageCount: state.sessionStats.pageCount + 1,
            totalOriginalBytes:
              state.sessionStats.totalOriginalBytes +
              result.data!.metrics.originalBytes,
            totalSurBytes:
              state.sessionStats.totalSurBytes + result.data!.metrics.surBytes,
            totalSaved:
              state.sessionStats.totalSaved +
              (result.data!.metrics.originalBytes -
                result.data!.metrics.surBytes),
          },
        }));
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Conversion failed';
      set({ error: errorMessage, isConverting: false });
    }
  },

  convertUrl: async (url) => {
    const { level } = get();

    set({ isConverting: true, error: null });

    try {
      const result = await window.surBrowser.convertUrlToSUR(url, level);

      set({ result, isConverting: false });

      // Update session stats
      if (result.success && result.data) {
        set((state) => ({
          sessionStats: {
            pageCount: state.sessionStats.pageCount + 1,
            totalOriginalBytes:
              state.sessionStats.totalOriginalBytes +
              result.data!.metrics.originalBytes,
            totalSurBytes:
              state.sessionStats.totalSurBytes + result.data!.metrics.surBytes,
            totalSaved:
              state.sessionStats.totalSaved +
              (result.data!.metrics.originalBytes -
                result.data!.metrics.surBytes),
          },
        }));
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Conversion failed';
      set({ error: errorMessage, isConverting: false });
    }
  },

  checkHealth: async () => {
    try {
      const health = await window.surBrowser.checkProxyHealth();
      set({ proxyHealth: health });
    } catch (error) {
      set({
        proxyHealth: {
          online: false,
          latencyMs: 0,
          error: error instanceof Error ? error.message : 'Health check failed',
        },
      });
    }
  },

  reset: () =>
    set({
      result: null,
      error: null,
      isConverting: false,
    }),
}));

// Utility: format bytes
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

// Utility: estimate token count (rough approximation)
export function estimateTokens(bytes: number): number {
  // Rough estimate: ~4 characters per token, ~1 byte per ASCII character
  return Math.round(bytes / 4);
}

// Utility: estimate cost saved (based on GPT-4 pricing ~$30/1M tokens)
export function estimateCostSaved(bytesSaved: number): number {
  const tokensSaved = estimateTokens(bytesSaved);
  return (tokensSaved / 1_000_000) * 30;
}
