/**
 * Global Type Declarations for Renderer Process
 *
 * Defines the window.surBrowser API exposed by the preload script.
 *
 * @module renderer/types/global
 */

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

  // Event Listeners
  onTabCreated: (callback: (tab: TabInfo) => void) => void;
  onTabUpdated: (callback: (tab: TabInfo) => void) => void;
  onTabClosed: (callback: (tabId: string) => void) => void;
  onTabNavigation: (callback: (tabId: string, url: string) => void) => void;
  onTabLoading: (callback: (tabId: string, isLoading: boolean) => void) => void;
  onTabTitle: (callback: (tabId: string, title: string) => void) => void;
  onTabFavicon: (callback: (tabId: string, favicon: string) => void) => void;

  // Cleanup
  removeListener: (channel: string) => void;
  removeAllListeners: (channel: string) => void;
}

declare global {
  interface Window {
    surBrowser: SURBrowserAPI;
    SpeechRecognition: typeof SpeechRecognition;
    webkitSpeechRecognition: typeof SpeechRecognition;
  }

  // Web Speech API types
  interface SpeechRecognitionEvent extends Event {
    readonly results: SpeechRecognitionResultList;
    readonly resultIndex: number;
  }

  interface SpeechRecognitionResultList {
    readonly length: number;
    item(index: number): SpeechRecognitionResult;
    [index: number]: SpeechRecognitionResult;
  }

  interface SpeechRecognitionResult {
    readonly length: number;
    readonly isFinal: boolean;
    item(index: number): SpeechRecognitionAlternative;
    [index: number]: SpeechRecognitionAlternative;
  }

  interface SpeechRecognitionAlternative {
    readonly transcript: string;
    readonly confidence: number;
  }

  interface SpeechRecognitionErrorEvent extends Event {
    readonly error: string;
    readonly message: string;
  }

  interface SpeechRecognition extends EventTarget {
    continuous: boolean;
    interimResults: boolean;
    lang: string;
    maxAlternatives: number;
    onaudioend: ((this: SpeechRecognition, ev: Event) => void) | null;
    onaudiostart: ((this: SpeechRecognition, ev: Event) => void) | null;
    onend: ((this: SpeechRecognition, ev: Event) => void) | null;
    onerror: ((this: SpeechRecognition, ev: SpeechRecognitionErrorEvent) => void) | null;
    onnomatch: ((this: SpeechRecognition, ev: Event) => void) | null;
    onresult: ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => void) | null;
    onsoundend: ((this: SpeechRecognition, ev: Event) => void) | null;
    onsoundstart: ((this: SpeechRecognition, ev: Event) => void) | null;
    onspeechend: ((this: SpeechRecognition, ev: Event) => void) | null;
    onspeechstart: ((this: SpeechRecognition, ev: Event) => void) | null;
    onstart: ((this: SpeechRecognition, ev: Event) => void) | null;
    start(): void;
    stop(): void;
    abort(): void;
  }

  const SpeechRecognition: {
    prototype: SpeechRecognition;
    new(): SpeechRecognition;
  };
}
