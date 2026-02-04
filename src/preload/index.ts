/**
 * Preload Script - Secure bridge between main and renderer processes
 *
 * Exposes a safe API to the renderer via contextBridge.
 * All communication with the main process goes through ipcRenderer.
 *
 * @module preload/index
 */

import { contextBridge, ipcRenderer } from 'electron';

// Type definitions for the exposed API
export interface TabInfo {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
}

export interface AppInfo {
  version: string;
  name: string;
  platform: string;
  arch: string;
  electron: string;
  chrome: string;
}

export interface ConversionResult {
  success: boolean;
  data?: {
    sur: unknown;
    metrics: {
      originalBytes: number;
      surBytes: number;
      processingMs: number;
      compressionRatio: number;
    };
  };
  error?: string;
}

export interface HealthStatus {
  online: boolean;
  latencyMs: number;
  version?: string;
  error?: string;
}

export interface SessionStats {
  cacheSize: number;
  cookieCount: number;
}

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface SearchResponse {
  query: string;
  results: SearchResult[];
  error?: string;
}

export interface BackgroundConversionResult {
  url: string;
  title: string;
  success: boolean;
  slim?: ConversionResult['data'];
  error?: string;
  loadTime?: number;
  convertTime?: number;
}

export interface SearchConvertResult {
  success: boolean;
  error?: string;
  searchResults: SearchResult[];
  conversionResults: BackgroundConversionResult[];
}

export interface SearchProgress {
  completed: number;
  total: number;
  result: BackgroundConversionResult;
}

// Chat Types
export interface CachedSURSource {
  id: string;
  url: string;
  title: string;
  originalBytes: number;
  surBytes: number;
  sur: unknown;
  fetchedAt: Date;
  usageCount: number;
}

export interface ChatResponse {
  success: boolean;
  message?: string;
  sources?: CachedSURSource[];
  tokensSaved?: number;
  error?: string;
}

export interface ChatHealthStatus {
  online: boolean;
  latencyMs: number;
  capabilities?: {
    chat: boolean;
    vision: boolean;
    document: boolean;
    data: boolean;
    video: boolean;
    localLLM: boolean;
    localVision: boolean;
  };
  error?: string;
}

export interface ConversationStats {
  id: string;
  sourceCount: number;
  totalOriginalBytes: number;
  totalSurBytes: number;
  totalTokensSaved: number;
  messageCount: number;
  ageMs: number;
}

export interface ChatProgress {
  completed: number;
  total: number;
  source: CachedSURSource;
}

// Options for sendMessage to support context-only mode
export interface SendMessageOptions {
  useExistingContext?: boolean;
  existingSources?: CachedSURSource[];
}

export interface ChatConverting {
  urls: string[];
  total: number;
}

export interface ChatStatus {
  step: string;
  message: string;
  detail?: string;
}

// Browser bounds for hybrid mode
export interface BrowserBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

// DOM Capture result (live page to SUR)
export interface CapturedDOMResult {
  tabId: string;
  url: string;
  title: string;
  success: boolean;
  sur?: ConversionResult['data'];
  error?: string;
  captureTime?: number;
}

// Define the API interface
export interface SURBrowserAPI {
  // App Info
  getVersion: () => Promise<string>;
  getAppInfo: () => Promise<AppInfo>;

  // Tab Management
  createTab: (url?: string) => Promise<TabInfo>;
  closeTab: (tabId: string) => Promise<boolean>;
  switchTab: (tabId: string) => Promise<boolean>;
  getTab: (tabId: string) => Promise<TabInfo | null>;
  getAllTabs: () => Promise<TabInfo[]>;
  getActiveTab: () => Promise<TabInfo | null>;

  // Navigation
  navigate: (tabId: string, url: string) => Promise<boolean>;
  goBack: (tabId: string) => Promise<boolean>;
  goForward: (tabId: string) => Promise<boolean>;
  reload: (tabId: string) => Promise<boolean>;
  stop: (tabId: string) => Promise<boolean>;

  // SLIM/SUR Conversion
  convertToSUR: (tabId: string, level?: number) => Promise<ConversionResult>;
  convertUrlToSUR: (url: string, level?: number) => Promise<ConversionResult>;
  checkProxyHealth: () => Promise<HealthStatus>;

  // Session Management
  clearSession: () => Promise<boolean>;
  clearCookies: (url?: string) => Promise<boolean>;
  clearCache: () => Promise<boolean>;
  getSessionStats: () => Promise<SessionStats>;

  // Settings
  setHeaderHeight: (height: number) => Promise<boolean>;
  setUserAgent: (userAgent: string) => Promise<boolean>;
  hideView: (tabId: string, hide: boolean) => Promise<boolean>;
  hideAllViews: () => Promise<boolean>;
  showActiveView: () => Promise<boolean>;
  setBrowserBounds: (bounds: BrowserBounds | null) => Promise<boolean>;

  // Web Search
  searchWeb: (query: string, maxResults?: number) => Promise<{ success: boolean; data?: SearchResponse; error?: string }>;
  searchAndConvert: (query: string, level?: number, maxResults?: number) => Promise<SearchConvertResult>;

  // Chat / FRUX Integration
  sendMessage: (message: string, conversationId: string, options?: SendMessageOptions) => Promise<ChatResponse>;
  checkChatHealth: () => Promise<ChatHealthStatus>;
  getSURSources: (conversationId: string) => Promise<CachedSURSource[]>;
  getConversationStats: (conversationId: string) => Promise<ConversationStats | null>;
  clearConversationContext: (conversationId: string) => Promise<boolean>;
  convertAndAddToContext: (conversationId: string, url: string, level?: number) => Promise<{ success: boolean; source?: CachedSURSource; error?: string }>;

  // Event Listeners
  onTabCreated: (callback: (tab: TabInfo) => void) => void;
  onTabUpdated: (callback: (tab: TabInfo) => void) => void;
  onTabClosed: (callback: (tabId: string) => void) => void;
  onTabNavigation: (callback: (tabId: string, url: string) => void) => void;
  onTabLoading: (callback: (tabId: string, isLoading: boolean) => void) => void;
  onTabTitle: (callback: (tabId: string, title: string) => void) => void;
  onTabFavicon: (callback: (tabId: string, favicon: string) => void) => void;
  onSearchResults: (callback: (results: SearchResponse) => void) => void;
  onSearchProgress: (callback: (progress: SearchProgress) => void) => void;

  // Chat Events
  onChatConverting: (callback: (data: ChatConverting) => void) => void;
  onChatProgress: (callback: (progress: ChatProgress) => void) => void;
  onChatStatus: (callback: (status: ChatStatus) => void) => void;

  // DOM Capture (Live Page to SUR)
  captureDOM: (tabId: string, level?: number) => Promise<CapturedDOMResult>;
  captureActiveDOM: (level?: number) => Promise<CapturedDOMResult>;
  setAutoCapture: (enabled: boolean) => Promise<boolean>;
  setAutoCaptureLevel: (level: number) => Promise<number>;
  isAutoCaptureEnabled: () => Promise<boolean>;
  onDOMCaptured: (callback: (result: CapturedDOMResult) => void) => void;

  // Cleanup
  removeListener: (channel: string) => void;
  removeAllListeners: (channel: string) => void;
}

// Expose the API to the renderer process
contextBridge.exposeInMainWorld('surBrowser', {
  // =========================================================================
  // App Info
  // =========================================================================

  getVersion: () => ipcRenderer.invoke('app:version'),
  getAppInfo: () => ipcRenderer.invoke('app:info'),

  // =========================================================================
  // Tab Management
  // =========================================================================

  createTab: (url?: string) => ipcRenderer.invoke('tab:create', url),
  closeTab: (tabId: string) => ipcRenderer.invoke('tab:close', tabId),
  switchTab: (tabId: string) => ipcRenderer.invoke('tab:switch', tabId),
  getTab: (tabId: string) => ipcRenderer.invoke('tab:get', tabId),
  getAllTabs: () => ipcRenderer.invoke('tab:getAll'),
  getActiveTab: () => ipcRenderer.invoke('tab:getActive'),

  // =========================================================================
  // Navigation
  // =========================================================================

  navigate: (tabId: string, url: string) => ipcRenderer.invoke('nav:go', tabId, url),
  goBack: (tabId: string) => ipcRenderer.invoke('nav:back', tabId),
  goForward: (tabId: string) => ipcRenderer.invoke('nav:forward', tabId),
  reload: (tabId: string) => ipcRenderer.invoke('nav:reload', tabId),
  stop: (tabId: string) => ipcRenderer.invoke('nav:stop', tabId),

  // =========================================================================
  // SLIM/SUR Conversion
  // =========================================================================

  convertToSUR: (tabId: string, level: number = 5) =>
    ipcRenderer.invoke('slim:convert', tabId, level),

  convertUrlToSUR: (url: string, level: number = 5) =>
    ipcRenderer.invoke('slim:convertUrl', url, level),

  checkProxyHealth: () => ipcRenderer.invoke('slim:health'),

  // =========================================================================
  // Web Search
  // =========================================================================

  searchWeb: (query: string, maxResults: number = 10) =>
    ipcRenderer.invoke('search:web', query, maxResults),

  searchAndConvert: (query: string, level: number = 5, maxResults: number = 5) =>
    ipcRenderer.invoke('search:convert', query, level, maxResults),

  // =========================================================================
  // Chat / FRUX Integration
  // =========================================================================

  // Set API key for FRUX - validates and returns true if valid
  setApiKey: (apiKey: string) => ipcRenderer.invoke('chat:setApiKey', apiKey),

  // Get current API key status (not the key itself for security)
  hasApiKey: () => ipcRenderer.invoke('chat:hasApiKey'),

  sendMessage: (message: string, conversationId: string, options?: SendMessageOptions) =>
    ipcRenderer.invoke('chat:send', message, conversationId, options),

  checkChatHealth: () => ipcRenderer.invoke('chat:health'),

  getSURSources: (conversationId: string) =>
    ipcRenderer.invoke('sur:getSources', conversationId),

  getConversationStats: (conversationId: string) =>
    ipcRenderer.invoke('sur:getStats', conversationId),

  clearConversationContext: (conversationId: string) =>
    ipcRenderer.invoke('sur:clearContext', conversationId),

  convertAndAddToContext: (conversationId: string, url: string, level: number = 5) =>
    ipcRenderer.invoke('sur:convertAndAdd', conversationId, url, level),

  // =========================================================================
  // Session Management
  // =========================================================================

  clearSession: () => ipcRenderer.invoke('session:clear'),
  clearCookies: (url?: string) => ipcRenderer.invoke('session:clearCookies', url),
  clearCache: () => ipcRenderer.invoke('session:clearCache'),
  getSessionStats: () => ipcRenderer.invoke('session:stats'),

  // =========================================================================
  // Settings
  // =========================================================================

  setHeaderHeight: (height: number) => ipcRenderer.invoke('settings:setHeaderHeight', height),
  setUserAgent: (userAgent: string) => ipcRenderer.invoke('settings:setUserAgent', userAgent),
  hideView: (tabId: string, hide: boolean) => ipcRenderer.invoke('view:hide', tabId, hide),
  hideAllViews: () => ipcRenderer.invoke('view:hideAll'),
  showActiveView: () => ipcRenderer.invoke('view:showActive'),
  setBrowserBounds: (bounds: BrowserBounds | null) => ipcRenderer.invoke('settings:setBrowserBounds', bounds),

  // =========================================================================
  // Event Listeners
  // =========================================================================

  onTabCreated: (callback: (tab: TabInfo) => void) => {
    ipcRenderer.on('tab:created', (_event, tab) => callback(tab));
  },

  onTabUpdated: (callback: (tab: TabInfo) => void) => {
    ipcRenderer.on('tab:updated', (_event, tab) => callback(tab));
  },

  onTabClosed: (callback: (tabId: string) => void) => {
    ipcRenderer.on('tab:closed', (_event, tabId) => callback(tabId));
  },

  onTabNavigation: (callback: (tabId: string, url: string) => void) => {
    ipcRenderer.on('tab:navigation', (_event, tabId, url) => callback(tabId, url));
  },

  onTabLoading: (callback: (tabId: string, isLoading: boolean) => void) => {
    ipcRenderer.on('tab:loading', (_event, tabId, isLoading) => callback(tabId, isLoading));
  },

  onTabTitle: (callback: (tabId: string, title: string) => void) => {
    ipcRenderer.on('tab:title', (_event, tabId, title) => callback(tabId, title));
  },

  onTabFavicon: (callback: (tabId: string, favicon: string) => void) => {
    ipcRenderer.on('tab:favicon', (_event, tabId, favicon) => callback(tabId, favicon));
  },

  onSearchResults: (callback: (results: SearchResponse) => void) => {
    ipcRenderer.on('search:results', (_event, results) => callback(results));
  },

  onSearchProgress: (callback: (progress: SearchProgress) => void) => {
    ipcRenderer.on('search:progress', (_event, progress) => callback(progress));
  },

  onChatConverting: (callback: (data: ChatConverting) => void) => {
    ipcRenderer.on('chat:converting', (_event, data) => callback(data));
  },

  onChatProgress: (callback: (progress: ChatProgress) => void) => {
    ipcRenderer.on('chat:progress', (_event, progress) => callback(progress));
  },

  onChatStatus: (callback: (status: ChatStatus) => void) => {
    ipcRenderer.on('chat:status', (_event, status) => callback(status));
  },

  // =========================================================================
  // DOM Capture (Live Page to SUR)
  // =========================================================================

  captureDOM: (tabId: string, level: number = 5) =>
    ipcRenderer.invoke('dom:capture', tabId, level),

  captureActiveDOM: (level: number = 5) =>
    ipcRenderer.invoke('dom:captureActive', level),

  setAutoCapture: (enabled: boolean) =>
    ipcRenderer.invoke('dom:setAutoCapture', enabled),

  setAutoCaptureLevel: (level: number) =>
    ipcRenderer.invoke('dom:setAutoCaptureLevel', level),

  isAutoCaptureEnabled: () =>
    ipcRenderer.invoke('dom:isAutoCaptureEnabled'),

  onDOMCaptured: (callback: (result: CapturedDOMResult) => void) => {
    ipcRenderer.on('dom:captured', (_event, result) => callback(result));
  },

  // =========================================================================
  // Cleanup
  // =========================================================================

  removeListener: (channel: string) => {
    ipcRenderer.removeAllListeners(channel);
  },

  removeAllListeners: (channel: string) => {
    ipcRenderer.removeAllListeners(channel);
  },
} as SURBrowserAPI);

// TypeScript declaration for window.surBrowser
declare global {
  interface Window {
    surBrowser: SURBrowserAPI;
  }
}
