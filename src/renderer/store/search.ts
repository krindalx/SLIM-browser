/**
 * Search Store - Zustand store for web search state
 *
 * Manages search queries, results, and background conversion progress.
 *
 * @module renderer/store/search
 */

import { create } from 'zustand';

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface ConversionMetrics {
  originalBytes: number;
  surBytes: number;
  processingMs: number;
  compressionRatio: number;
}

export interface BackgroundConversionResult {
  url: string;
  title: string;
  success: boolean;
  slim?: {
    sur: unknown;
    metrics: ConversionMetrics;
  };
  error?: string;
  loadTime?: number;
  convertTime?: number;
}

export interface SearchConvertResult {
  searchResult: SearchResult;
  conversionResult?: BackgroundConversionResult;
  status: 'pending' | 'loading' | 'converting' | 'completed' | 'error';
}

interface SearchState {
  // Current search
  query: string;
  isSearching: boolean;
  error: string | null;

  // Results
  searchResults: SearchResult[];
  conversionResults: Map<string, BackgroundConversionResult>;
  combinedResults: SearchConvertResult[];

  // Progress
  totalToConvert: number;
  completedConversions: number;

  // Settings
  level: number;
  maxResults: number;

  // Actions
  setQuery: (query: string) => void;
  setLevel: (level: number) => void;
  setMaxResults: (maxResults: number) => void;
  setSearching: (isSearching: boolean) => void;
  setError: (error: string | null) => void;

  // Search actions
  search: (query: string) => Promise<void>;
  searchAndConvert: (query: string) => Promise<void>;

  // Progress updates (called from IPC events)
  setSearchResults: (results: SearchResult[]) => void;
  updateConversionProgress: (
    completed: number,
    total: number,
    result: BackgroundConversionResult
  ) => void;

  // Reset
  reset: () => void;
  clearResults: () => void;
}

export const useSearchStore = create<SearchState>((set, get) => ({
  query: '',
  isSearching: false,
  error: null,
  searchResults: [],
  conversionResults: new Map(),
  combinedResults: [],
  totalToConvert: 0,
  completedConversions: 0,
  level: 5,
  maxResults: 5,

  setQuery: (query) => set({ query }),
  setLevel: (level) => set({ level }),
  setMaxResults: (maxResults) => set({ maxResults }),
  setSearching: (isSearching) => set({ isSearching }),
  setError: (error) => set({ error }),

  search: async (query) => {
    set({
      query,
      isSearching: true,
      error: null,
      searchResults: [],
      combinedResults: [],
    });

    try {
      const { maxResults } = get();
      const response = await window.surBrowser.searchWeb(query, maxResults);

      if (response.success && response.data) {
        const results = response.data.results;
        const combined = results.map((r) => ({
          searchResult: r,
          status: 'completed' as const,
        }));

        set({
          searchResults: results,
          combinedResults: combined,
          isSearching: false,
        });
      } else {
        set({
          error: response.error || 'Search failed',
          isSearching: false,
        });
      }
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Search failed',
        isSearching: false,
      });
    }
  },

  searchAndConvert: async (query) => {
    const { level, maxResults } = get();

    set({
      query,
      isSearching: true,
      error: null,
      searchResults: [],
      conversionResults: new Map(),
      combinedResults: [],
      totalToConvert: 0,
      completedConversions: 0,
    });

    try {
      const response = await window.surBrowser.searchAndConvert(
        query,
        level,
        maxResults
      );

      if (response.success) {
        // Final results are set here
        // Progress updates happen via IPC events
        set({ isSearching: false });
      } else {
        set({
          error: response.error || 'Search and convert failed',
          isSearching: false,
        });
      }
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Search and convert failed',
        isSearching: false,
      });
    }
  },

  setSearchResults: (results) => {
    // Called when initial search results arrive
    const combined = results.map((r) => ({
      searchResult: r,
      status: 'pending' as const,
    }));

    set({
      searchResults: results,
      combinedResults: combined,
      totalToConvert: results.length,
      completedConversions: 0,
    });
  },

  updateConversionProgress: (completed, total, result) => {
    set((state) => {
      // Add conversion result to map
      const newConversionResults = new Map(state.conversionResults);
      newConversionResults.set(result.url, result);

      // Update combined results
      const newCombined = state.combinedResults.map((item) => {
        if (item.searchResult.url === result.url) {
          return {
            ...item,
            conversionResult: result,
            status: result.success ? ('completed' as const) : ('error' as const),
          };
        }
        return item;
      });

      return {
        conversionResults: newConversionResults,
        combinedResults: newCombined,
        completedConversions: completed,
        totalToConvert: total,
      };
    });
  },

  reset: () =>
    set({
      query: '',
      isSearching: false,
      error: null,
      searchResults: [],
      conversionResults: new Map(),
      combinedResults: [],
      totalToConvert: 0,
      completedConversions: 0,
    }),

  clearResults: () =>
    set({
      searchResults: [],
      conversionResults: new Map(),
      combinedResults: [],
      totalToConvert: 0,
      completedConversions: 0,
      error: null,
    }),
}));

// Initialize IPC listeners for progress updates
export function initializeSearchListeners(): void {
  // Listen for search results
  window.surBrowser.onSearchResults((response) => {
    useSearchStore.getState().setSearchResults(response.results);
  });

  // Listen for conversion progress
  window.surBrowser.onSearchProgress((progress) => {
    useSearchStore
      .getState()
      .updateConversionProgress(progress.completed, progress.total, progress.result);
  });
}
