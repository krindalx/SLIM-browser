/**
 * BrowserViewPool - Manages browser tabs as BrowserView instances
 *
 * Each tab is a BrowserView attached to the main window.
 * Views are managed in a pool for efficient creation/destruction.
 *
 * @module main/browser-view-pool
 */

import { BrowserView, BrowserWindow, session } from 'electron';
import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import { slimClient, ConversionResult } from './slim-client';

export interface TabInfo {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
}

export interface BackgroundConversionResult {
  url: string;
  title: string;
  success: boolean;
  slim?: ConversionResult;
  error?: string;
  loadTime?: number;
  convertTime?: number;
}

export interface CapturedDOMResult {
  tabId: string;
  url: string;
  title: string;
  success: boolean;
  sur?: ConversionResult;
  error?: string;
  captureTime?: number;
}

export interface BrowserViewPoolEvents {
  'tab-created': (tab: TabInfo) => void;
  'tab-updated': (tab: TabInfo) => void;
  'tab-closed': (tabId: string) => void;
  'tab-navigation': (tabId: string, url: string) => void;
  'tab-loading': (tabId: string, isLoading: boolean) => void;
  'tab-title': (tabId: string, title: string) => void;
  'tab-favicon': (tabId: string, favicon: string) => void;
  'dom-captured': (result: CapturedDOMResult) => void;
}

export interface BrowserBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class BrowserViewPool extends EventEmitter {
  private views: Map<string, BrowserView> = new Map();
  private activeTabId: string | null = null;
  private mainWindow: BrowserWindow | null = null;
  private headerHeight = 80; // Height of the UI header (tabs + address bar)
  private customBounds: BrowserBounds | null = null; // Custom bounds for hybrid mode
  private autoCaptureEnabled = true; // Auto-capture DOM on page load
  private autoCaptureLevel = 8; // SUR conversion level for auto-capture (higher = more content)
  private captureDebounceTimers: Map<string, NodeJS.Timeout> = new Map();
  private captureDebounceDelay = 1500; // Wait 1.5s after load to capture (allow JS to finish)

  constructor() {
    super();
  }

  /**
   * Enable or disable automatic DOM capture on page load
   */
  setAutoCaptureEnabled(enabled: boolean): void {
    this.autoCaptureEnabled = enabled;
    console.log(`[BrowserViewPool] Auto-capture ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Set the SUR conversion level for auto-capture
   */
  setAutoCaptureLevel(level: number): void {
    this.autoCaptureLevel = Math.max(1, Math.min(10, level));
    console.log(`[BrowserViewPool] Auto-capture level set to ${this.autoCaptureLevel}`);
  }

  /**
   * Check if auto-capture is enabled
   */
  isAutoCaptureEnabled(): boolean {
    return this.autoCaptureEnabled;
  }

  /**
   * Initialize the pool with the main window
   */
  initialize(window: BrowserWindow): void {
    this.mainWindow = window;

    // Handle window resize
    window.on('resize', () => {
      this.resizeActiveView();
    });

    console.log('[BrowserViewPool] Initialized');
  }

  /**
   * Set the header height (UI area above browser content)
   */
  setHeaderHeight(height: number): void {
    this.headerHeight = height;
    this.resizeActiveView();
  }

  /**
   * Set custom bounds for the browser view (for hybrid 3-panel layout)
   * Pass null to reset to default full-width mode
   */
  setCustomBounds(bounds: BrowserBounds | null): void {
    this.customBounds = bounds;
    this.resizeActiveView();
    // Note: Logging removed to reduce spam
  }

  /**
   * Get current custom bounds (for debugging)
   */
  getCustomBounds(): BrowserBounds | null {
    return this.customBounds;
  }

  /**
   * Create a new tab with optional URL
   */
  createTab(url: string = 'about:blank'): string {
    if (!this.mainWindow) {
      throw new Error('BrowserViewPool not initialized');
    }

    const tabId = uuidv4();

    // Create BrowserView with session partition for isolation
    const view = new BrowserView({
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        partition: 'persist:sur-browser', // Shared session for login persistence
      },
    });

    // Store the view
    this.views.set(tabId, view);

    // Set up event listeners
    this.setupViewListeners(tabId, view);

    // Load the URL
    if (url !== 'about:blank') {
      view.webContents.loadURL(this.normalizeUrl(url));
    }

    // Emit tab created event
    const tabInfo = this.getTabInfo(tabId);
    if (tabInfo) {
      this.emit('tab-created', tabInfo);
    }

    console.log(`[BrowserViewPool] Created tab ${tabId} with URL: ${url}`);

    // If this is the first tab, make it active
    if (this.views.size === 1) {
      this.switchToTab(tabId);
    }

    return tabId;
  }

  /**
   * Create a hidden tab for background operations (e.g., search conversion)
   */
  createHiddenTab(url: string): string {
    const tabId = uuidv4();

    const view = new BrowserView({
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        partition: 'persist:sur-browser',
        offscreen: true, // Enable offscreen rendering
      },
    });

    this.views.set(tabId, view);

    // Don't attach to window - keep it hidden
    if (url !== 'about:blank') {
      view.webContents.loadURL(this.normalizeUrl(url));
    }

    console.log(`[BrowserViewPool] Created hidden tab ${tabId}`);
    return tabId;
  }

  /**
   * Close and destroy a tab
   */
  closeTab(tabId: string): boolean {
    const view = this.views.get(tabId);
    if (!view) {
      return false;
    }

    // If closing active tab, switch to another
    if (tabId === this.activeTabId) {
      const tabIds = Array.from(this.views.keys());
      const currentIndex = tabIds.indexOf(tabId);
      const newActiveId = tabIds[currentIndex - 1] || tabIds[currentIndex + 1];

      if (newActiveId) {
        this.switchToTab(newActiveId);
      } else {
        this.activeTabId = null;
        if (this.mainWindow) {
          this.mainWindow.setBrowserView(null as unknown as BrowserView);
        }
      }
    }

    // Properly destroy the view - first remove from window, then destroy webContents
    this.views.delete(tabId);

    // Stop any loading
    if (view.webContents && !view.webContents.isDestroyed()) {
      view.webContents.stop();
      // Clear cache for this view to free memory
      view.webContents.session.clearCache().catch(() => {});
      // Destroy webContents
      (view.webContents as unknown as { destroy: () => void }).destroy();
    }

    this.emit('tab-closed', tabId);
    console.log(`[BrowserViewPool] Closed and destroyed tab ${tabId}`);

    return true;
  }

  /**
   * Switch to a specific tab
   */
  switchToTab(tabId: string): boolean {
    const view = this.views.get(tabId);
    if (!view || !this.mainWindow) {
      return false;
    }

    // Set the active view
    this.mainWindow.setBrowserView(view);
    this.activeTabId = tabId;

    // Resize to fit window
    this.resizeActiveView();

    // Emit updated event for the newly active tab
    const tabInfo = this.getTabInfo(tabId);
    if (tabInfo) {
      this.emit('tab-updated', tabInfo);
    }

    console.log(`[BrowserViewPool] Switched to tab ${tabId}`);
    return true;
  }

  /**
   * Navigate a tab to a URL
   */
  navigate(tabId: string, url: string): boolean {
    const view = this.views.get(tabId);
    if (!view) {
      return false;
    }

    const normalizedUrl = this.normalizeUrl(url);
    view.webContents.loadURL(normalizedUrl);

    console.log(`[BrowserViewPool] Navigating tab ${tabId} to ${normalizedUrl}`);
    return true;
  }

  /**
   * Go back in history
   */
  goBack(tabId: string): boolean {
    const view = this.views.get(tabId);
    if (!view || !view.webContents.canGoBack()) {
      return false;
    }

    view.webContents.goBack();
    return true;
  }

  /**
   * Go forward in history
   */
  goForward(tabId: string): boolean {
    const view = this.views.get(tabId);
    if (!view || !view.webContents.canGoForward()) {
      return false;
    }

    view.webContents.goForward();
    return true;
  }

  /**
   * Reload the current page
   */
  reload(tabId: string): boolean {
    const view = this.views.get(tabId);
    if (!view) {
      return false;
    }

    view.webContents.reload();
    return true;
  }

  /**
   * Stop loading
   */
  stop(tabId: string): boolean {
    const view = this.views.get(tabId);
    if (!view) {
      return false;
    }

    view.webContents.stop();
    return true;
  }

  /**
   * Get the rendered HTML from a tab (for SLIM conversion)
   */
  async extractHTML(tabId: string): Promise<string> {
    const view = this.views.get(tabId);
    if (!view) {
      throw new Error(`Tab ${tabId} not found`);
    }

    const html = await view.webContents.executeJavaScript(
      'document.documentElement.outerHTML'
    );

    return html;
  }

  /**
   * Capture the rendered DOM from a tab and convert to SUR format
   * This captures exactly what the user sees (after JS execution)
   */
  async captureRenderedDOM(tabId: string, level: number = 5): Promise<CapturedDOMResult> {
    const startTime = Date.now();
    const view = this.views.get(tabId);

    if (!view) {
      return {
        tabId,
        url: '',
        title: '',
        success: false,
        error: `Tab ${tabId} not found`,
      };
    }

    const url = view.webContents.getURL();
    const title = view.webContents.getTitle() || url;

    // Skip capture for special URLs
    if (!url || url === 'about:blank' || url.startsWith('chrome://')) {
      return {
        tabId,
        url,
        title,
        success: false,
        error: 'Cannot capture special URLs',
      };
    }

    try {
      // Extract the rendered DOM (after JS execution)
      console.log(`[BrowserViewPool] Capturing rendered DOM for ${url}`);
      const html = await view.webContents.executeJavaScript(
        'document.documentElement.outerHTML'
      );

      // Convert to SUR format
      const sur = await slimClient.convertHTML(html, level, url);
      const captureTime = Date.now() - startTime;

      const result: CapturedDOMResult = {
        tabId,
        url,
        title,
        success: true,
        sur,
        captureTime,
      };

      console.log(`[BrowserViewPool] DOM captured for ${url} in ${captureTime}ms (${sur.metrics.originalBytes}B → ${sur.metrics.surBytes}B)`);

      // Emit event for listeners
      this.emit('dom-captured', result);

      return result;
    } catch (error) {
      console.error(`[BrowserViewPool] DOM capture failed for ${url}:`, error);

      const result: CapturedDOMResult = {
        tabId,
        url,
        title,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        captureTime: Date.now() - startTime,
      };

      this.emit('dom-captured', result);

      return result;
    }
  }

  /**
   * Schedule auto-capture with debounce (waits for JS to finish executing)
   */
  private scheduleAutoCapture(tabId: string): void {
    // Cancel any pending capture for this tab
    const existingTimer = this.captureDebounceTimers.get(tabId);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    const view = this.views.get(tabId);
    if (!view) return;

    const url = view.webContents.getURL();

    // Skip auto-capture for special URLs
    if (!url || url === 'about:blank' || url.startsWith('chrome://')) {
      return;
    }

    console.log(`[BrowserViewPool] Scheduling auto-capture for ${url} in ${this.captureDebounceDelay}ms`);

    // Schedule capture after delay (to allow JS to finish)
    const timer = setTimeout(async () => {
      this.captureDebounceTimers.delete(tabId);

      // Only capture if this is still the active tab
      if (tabId === this.activeTabId) {
        await this.captureRenderedDOM(tabId, this.autoCaptureLevel);
      }
    }, this.captureDebounceDelay);

    this.captureDebounceTimers.set(tabId, timer);
  }

  /**
   * Wait for a tab to finish loading
   */
  waitForLoad(tabId: string, timeout: number = 30000): Promise<void> {
    return new Promise((resolve, reject) => {
      const view = this.views.get(tabId);
      if (!view) {
        reject(new Error(`Tab ${tabId} not found`));
        return;
      }

      // If already loaded, resolve immediately
      if (!view.webContents.isLoading()) {
        resolve();
        return;
      }

      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`Timeout waiting for tab ${tabId} to load`));
      }, timeout);

      const onFinish = () => {
        cleanup();
        // Small delay to ensure JS has executed
        setTimeout(resolve, 500);
      };

      const cleanup = () => {
        clearTimeout(timer);
        view.webContents.removeListener('did-finish-load', onFinish);
        view.webContents.removeListener('did-fail-load', onError);
      };

      const onError = (_event: Electron.Event, errorCode: number, errorDescription: string) => {
        cleanup();
        reject(new Error(`Failed to load: ${errorDescription} (${errorCode})`));
      };

      view.webContents.on('did-finish-load', onFinish);
      view.webContents.on('did-fail-load', onError);
    });
  }

  /**
   * Get info about a specific tab
   */
  getTabInfo(tabId: string): TabInfo | null {
    const view = this.views.get(tabId);
    if (!view) {
      return null;
    }

    return {
      id: tabId,
      url: view.webContents.getURL(),
      title: view.webContents.getTitle() || 'New Tab',
      isLoading: view.webContents.isLoading(),
      canGoBack: view.webContents.canGoBack(),
      canGoForward: view.webContents.canGoForward(),
    };
  }

  /**
   * Get info about all tabs
   */
  getAllTabs(): TabInfo[] {
    const tabs: TabInfo[] = [];
    for (const tabId of this.views.keys()) {
      const info = this.getTabInfo(tabId);
      if (info) {
        tabs.push(info);
      }
    }
    return tabs;
  }

  /**
   * Get the active tab ID
   */
  getActiveTabId(): string | null {
    return this.activeTabId;
  }

  /**
   * Get the webContents of a tab (for advanced operations)
   */
  getWebContents(tabId: string): Electron.WebContents | null {
    const view = this.views.get(tabId);
    return view?.webContents || null;
  }

  /**
   * Set up event listeners for a BrowserView
   */
  private setupViewListeners(tabId: string, view: BrowserView): void {
    const webContents = view.webContents;

    // Navigation events
    webContents.on('did-start-loading', () => {
      this.emit('tab-loading', tabId, true);
      const info = this.getTabInfo(tabId);
      if (info) {
        this.emit('tab-updated', info);
      }
    });

    webContents.on('did-stop-loading', () => {
      this.emit('tab-loading', tabId, false);
      const info = this.getTabInfo(tabId);
      if (info) {
        this.emit('tab-updated', info);
      }

      // Auto-capture DOM after page load (with debounce)
      if (this.autoCaptureEnabled && tabId === this.activeTabId) {
        this.scheduleAutoCapture(tabId);
      }
    });

    webContents.on('did-navigate', (_event, url) => {
      this.emit('tab-navigation', tabId, url);
      const info = this.getTabInfo(tabId);
      if (info) {
        this.emit('tab-updated', info);
      }
    });

    webContents.on('did-navigate-in-page', (_event, url) => {
      this.emit('tab-navigation', tabId, url);
      const info = this.getTabInfo(tabId);
      if (info) {
        this.emit('tab-updated', info);
      }
    });

    // Title change
    webContents.on('page-title-updated', (_event, title) => {
      this.emit('tab-title', tabId, title);
      const info = this.getTabInfo(tabId);
      if (info) {
        this.emit('tab-updated', info);
      }
    });

    // Favicon change
    webContents.on('page-favicon-updated', (_event, favicons) => {
      if (favicons.length > 0) {
        this.emit('tab-favicon', tabId, favicons[0]);
      }
    });

    // Handle new window requests (open in new tab)
    webContents.setWindowOpenHandler(({ url }) => {
      this.createTab(url);
      return { action: 'deny' };
    });
  }

  /**
   * Hide or show the BrowserView
   * When hidden, the React UI shows through
   */
  hideView(tabId: string, hide: boolean): void {
    const view = this.views.get(tabId);
    if (!view || !this.mainWindow) return;

    if (hide) {
      // Remove from window to show React UI
      this.mainWindow.setBrowserView(null as unknown as BrowserView);
      console.log(`[BrowserViewPool] Hidden view for tab ${tabId}`);
    } else {
      // Re-attach and resize
      this.mainWindow.setBrowserView(view);
      this.resizeActiveView();
      console.log(`[BrowserViewPool] Shown view for tab ${tabId}`);
    }
  }

  /**
   * Hide all BrowserViews (removes current view from window)
   * Used when showing fullscreen modals like graph explorer
   */
  hideAllViews(): void {
    if (!this.mainWindow) return;
    this.mainWindow.setBrowserView(null as unknown as BrowserView);
    console.log('[BrowserViewPool] All views hidden');
  }

  /**
   * Show the currently active view again
   * Used when closing fullscreen modals
   */
  showActiveView(): void {
    if (!this.mainWindow || !this.activeTabId) return;
    const view = this.views.get(this.activeTabId);
    if (view) {
      this.mainWindow.setBrowserView(view);
      this.resizeActiveView();
      console.log(`[BrowserViewPool] Active view shown: ${this.activeTabId}`);
    }
  }

  /**
   * Check if a URL should show the welcome screen (hide BrowserView)
   */
  shouldShowWelcome(url: string): boolean {
    return !url || url === '' || url === 'about:blank';
  }

  /**
   * Resize the active view to fit the window or use custom bounds
   */
  private resizeActiveView(): void {
    if (!this.mainWindow || !this.activeTabId) {
      return;
    }

    const view = this.views.get(this.activeTabId);
    if (!view) {
      return;
    }

    // Use custom bounds if set (hybrid mode)
    if (this.customBounds) {
      view.setBounds(this.customBounds);
      return;
    }

    // Default: full width below header
    const bounds = this.mainWindow.getBounds();
    view.setBounds({
      x: 0,
      y: this.headerHeight,
      width: bounds.width,
      height: bounds.height - this.headerHeight,
    });
  }

  /**
   * Normalize a URL (add protocol if missing)
   */
  private normalizeUrl(url: string): string {
    const trimmed = url.trim();

    // Already has protocol
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }

    // Looks like a URL (has dot and no spaces)
    if (trimmed.includes('.') && !trimmed.includes(' ')) {
      return `https://${trimmed}`;
    }

    // Treat as search query (could be enhanced to use search engine)
    return `https://duckduckgo.com/?q=${encodeURIComponent(trimmed)}`;
  }

  /**
   * Deep capture a URL - loads in hidden BrowserView, waits for JS, captures rendered DOM
   * This is the "real" way to capture dynamic content (unlike SWR proxy which doesn't execute JS)
   */
  async deepCaptureURL(
    url: string,
    level: number = 8,
    jsWaitTime: number = 2000, // Wait for JS to execute after page load
    timeout: number = 30000
  ): Promise<BackgroundConversionResult> {
    const loadStart = Date.now();
    let tabId: string | null = null;

    try {
      console.log(`[BrowserViewPool] Deep capturing ${url} with JS wait ${jsWaitTime}ms`);

      // Create hidden tab and load URL
      tabId = this.createHiddenTab(url);

      // Wait for initial load
      await this.waitForLoad(tabId, timeout);

      // Additional wait for JS execution (crucial for dynamic sites like news)
      await new Promise(resolve => setTimeout(resolve, jsWaitTime));

      const loadTime = Date.now() - loadStart;

      // Get title and extract rendered DOM
      const view = this.views.get(tabId);
      if (!view) {
        throw new Error('Tab was closed unexpectedly');
      }

      const title = view.webContents.getTitle() || url;
      const html = await view.webContents.executeJavaScript(
        'document.documentElement.outerHTML'
      );

      // Convert to SUR (avoid storing html in memory longer than needed)
      const convertStart = Date.now();
      const sur = await slimClient.convertHTML(html, level, url);
      const convertTime = Date.now() - convertStart;

      // Minimal logging to reduce memory usage
      console.log(`[BrowserViewPool] Deep capture: ${url} (${loadTime}ms + ${convertTime}ms, ${Math.round(sur.metrics.originalBytes/1024)}KB → ${Math.round(sur.metrics.surBytes/1024)}KB)`);

      return {
        url,
        title,
        success: true,
        slim: sur,
        loadTime,
        convertTime,
      };
    } catch (error) {
      console.error(`[BrowserViewPool] Deep capture failed for ${url}:`, error);
      return {
        url,
        title: url,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    } finally {
      // Always clean up the hidden tab
      if (tabId) {
        this.closeTab(tabId);
      }
    }
  }

  /**
   * Deep capture multiple URLs with concurrency limit
   * Slower than SWR proxy but captures actual rendered content
   */
  async deepCaptureURLsBatch(
    urls: string[],
    level: number = 8,
    concurrency: number = 2, // Lower concurrency for stability
    jsWaitTime: number = 2000,
    onProgress?: (completed: number, total: number, result: BackgroundConversionResult) => void
  ): Promise<BackgroundConversionResult[]> {
    const results: BackgroundConversionResult[] = [];
    let completed = 0;

    const processUrl = async (url: string): Promise<BackgroundConversionResult> => {
      const result = await this.deepCaptureURL(url, level, jsWaitTime);
      completed++;
      if (onProgress) {
        onProgress(completed, urls.length, result);
      }
      return result;
    };

    // Use Promise pool pattern for concurrency control
    const pending: Promise<void>[] = [];
    const queue = [...urls];

    while (queue.length > 0 || pending.length > 0) {
      while (pending.length < concurrency && queue.length > 0) {
        const url = queue.shift()!;
        const promise = processUrl(url).then((result) => {
          results.push(result);
          pending.splice(pending.indexOf(promise), 1);
        });
        pending.push(promise);
      }

      if (pending.length > 0) {
        await Promise.race(pending);
      }
    }

    return results;
  }

  /**
   * Convert a URL in background (hidden tab)
   * Loads the page, extracts HTML, converts to SLIM, then closes
   * @deprecated Use deepCaptureURL instead for better JS support
   */
  async convertUrlInBackground(
    url: string,
    level: number = 5,
    timeout: number = 30000
  ): Promise<BackgroundConversionResult> {
    const loadStart = Date.now();
    let tabId: string | null = null;

    try {
      // Create hidden tab and load URL
      tabId = this.createHiddenTab(url);
      await this.waitForLoad(tabId, timeout);
      const loadTime = Date.now() - loadStart;

      // Get title
      const view = this.views.get(tabId);
      const title = view?.webContents.getTitle() || url;

      // Extract HTML
      const html = await this.extractHTML(tabId);

      // Convert to SLIM
      const convertStart = Date.now();
      const slim = await slimClient.convertHTML(html, level, url);
      const convertTime = Date.now() - convertStart;

      console.log(`[BrowserViewPool] Background converted ${url} in ${loadTime + convertTime}ms`);

      return {
        url,
        title,
        success: true,
        slim,
        loadTime,
        convertTime,
      };
    } catch (error) {
      console.error(`[BrowserViewPool] Background conversion failed for ${url}:`, error);
      return {
        url,
        title: url,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    } finally {
      // Always clean up the hidden tab
      if (tabId) {
        this.closeTab(tabId);
      }
    }
  }

  /**
   * Convert multiple URLs in background with concurrency limit
   */
  async convertUrlsBatch(
    urls: string[],
    level: number = 5,
    concurrency: number = 3,
    onProgress?: (completed: number, total: number, result: BackgroundConversionResult) => void
  ): Promise<BackgroundConversionResult[]> {
    const results: BackgroundConversionResult[] = [];
    let completed = 0;

    // Process in chunks for concurrency control
    const processUrl = async (url: string): Promise<BackgroundConversionResult> => {
      const result = await this.convertUrlInBackground(url, level);
      completed++;
      if (onProgress) {
        onProgress(completed, urls.length, result);
      }
      return result;
    };

    // Use Promise pool pattern for concurrency
    const pending: Promise<void>[] = [];
    const queue = [...urls];

    while (queue.length > 0 || pending.length > 0) {
      // Fill up to concurrency limit
      while (pending.length < concurrency && queue.length > 0) {
        const url = queue.shift()!;
        const promise = processUrl(url).then((result) => {
          results.push(result);
          pending.splice(pending.indexOf(promise), 1);
        });
        pending.push(promise);
      }

      // Wait for at least one to complete
      if (pending.length > 0) {
        await Promise.race(pending);
      }
    }

    return results;
  }

  /**
   * Destroy all views and cleanup
   */
  destroy(): void {
    for (const [tabId, view] of this.views) {
      (view.webContents as unknown as { destroy: () => void }).destroy();
      console.log(`[BrowserViewPool] Destroyed tab ${tabId}`);
    }
    this.views.clear();
    this.activeTabId = null;
    this.mainWindow = null;
  }
}

// Export singleton instance
export const browserViewPool = new BrowserViewPool();
