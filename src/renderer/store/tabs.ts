/**
 * Tabs Store - Zustand store for tab management
 *
 * Syncs with main process via IPC and maintains local UI state.
 * Automatically hides BrowserView when URL is about:blank to show React UI.
 *
 * @module renderer/store/tabs
 */

import { create } from 'zustand';

/**
 * Check if a URL should show the welcome screen (hide BrowserView)
 */
function shouldShowWelcome(url: string): boolean {
  return !url || url === '' || url === 'about:blank';
}

export interface TabInfo {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
}

interface TabsState {
  tabs: TabInfo[];
  activeTabId: string | null;

  // Actions
  setTabs: (tabs: TabInfo[]) => void;
  setActiveTab: (tabId: string | null) => void;
  addTab: (tab: TabInfo) => void;
  updateTab: (tab: TabInfo) => void;
  removeTab: (tabId: string) => void;

  // Async actions (call IPC)
  createTab: (url?: string) => Promise<void>;
  closeTab: (tabId: string) => Promise<void>;
  switchTab: (tabId: string) => Promise<void>;
  navigate: (url: string) => Promise<void>;
  goBack: () => Promise<void>;
  goForward: () => Promise<void>;
  reload: () => Promise<void>;
  stop: () => Promise<void>;

  // Initialization
  initialize: () => void;
}

export const useTabsStore = create<TabsState>((set, get) => ({
  tabs: [],
  activeTabId: null,

  // Sync actions
  setTabs: (tabs) => set({ tabs }),
  setActiveTab: (activeTabId) => set({ activeTabId }),

  addTab: (tab) =>
    set((state) => ({
      tabs: [...state.tabs, tab],
    })),

  updateTab: (updatedTab) =>
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === updatedTab.id ? updatedTab : tab
      ),
    })),

  removeTab: (tabId) =>
    set((state) => ({
      tabs: state.tabs.filter((tab) => tab.id !== tabId),
    })),

  // Async IPC actions
  createTab: async (url) => {
    try {
      const tab = await window.surBrowser.createTab(url);
      // Tab will be added via event listener
      set({ activeTabId: tab.id });
    } catch (error) {
      console.error('Failed to create tab:', error);
    }
  },

  closeTab: async (tabId) => {
    try {
      await window.surBrowser.closeTab(tabId);
      // Tab will be removed via event listener
    } catch (error) {
      console.error('Failed to close tab:', error);
    }
  },

  switchTab: async (tabId) => {
    try {
      await window.surBrowser.switchTab(tabId);
      set({ activeTabId: tabId });

      // Check if we should show welcome screen (hide BrowserView)
      const tabs = get().tabs;
      const tab = tabs.find((t) => t.id === tabId);
      if (tab) {
        const shouldHide = shouldShowWelcome(tab.url);
        await window.surBrowser.hideView(tabId, shouldHide);
      }
    } catch (error) {
      console.error('Failed to switch tab:', error);
    }
  },

  navigate: async (url) => {
    const { activeTabId } = get();
    if (!activeTabId) return;

    try {
      await window.surBrowser.navigate(activeTabId, url);
      // Show BrowserView since we're navigating to a real URL
      await window.surBrowser.hideView(activeTabId, false);
    } catch (error) {
      console.error('Failed to navigate:', error);
    }
  },

  goBack: async () => {
    const { activeTabId } = get();
    if (!activeTabId) return;

    try {
      await window.surBrowser.goBack(activeTabId);
    } catch (error) {
      console.error('Failed to go back:', error);
    }
  },

  goForward: async () => {
    const { activeTabId } = get();
    if (!activeTabId) return;

    try {
      await window.surBrowser.goForward(activeTabId);
    } catch (error) {
      console.error('Failed to go forward:', error);
    }
  },

  reload: async () => {
    const { activeTabId } = get();
    if (!activeTabId) return;

    try {
      await window.surBrowser.reload(activeTabId);
    } catch (error) {
      console.error('Failed to reload:', error);
    }
  },

  stop: async () => {
    const { activeTabId } = get();
    if (!activeTabId) return;

    try {
      await window.surBrowser.stop(activeTabId);
    } catch (error) {
      console.error('Failed to stop:', error);
    }
  },

  // Initialize: fetch existing tabs and set up event listeners
  initialize: () => {
    // Fetch existing tabs
    window.surBrowser.getAllTabs().then((tabs) => {
      set({ tabs });
    });

    // Get active tab
    window.surBrowser.getActiveTab().then((tab) => {
      if (tab) {
        set({ activeTabId: tab.id });
        // Hide BrowserView if URL is about:blank to show welcome screen
        const shouldHide = shouldShowWelcome(tab.url);
        window.surBrowser.hideView(tab.id, shouldHide);
      }
    });

    // Set up event listeners
    window.surBrowser.onTabCreated((tab) => {
      set((state) => ({
        tabs: [...state.tabs, tab],
        activeTabId: tab.id,
      }));
      // Hide BrowserView if URL is about:blank to show welcome screen
      const shouldHide = shouldShowWelcome(tab.url);
      window.surBrowser.hideView(tab.id, shouldHide);
    });

    window.surBrowser.onTabUpdated((tab) => {
      const { activeTabId } = get();
      set((state) => ({
        tabs: state.tabs.map((t) => (t.id === tab.id ? tab : t)),
      }));
      // Update BrowserView visibility if this is the active tab
      if (tab.id === activeTabId) {
        const shouldHide = shouldShowWelcome(tab.url);
        window.surBrowser.hideView(tab.id, shouldHide);
      }
    });

    window.surBrowser.onTabClosed((tabId) => {
      set((state) => ({
        tabs: state.tabs.filter((t) => t.id !== tabId),
        activeTabId:
          state.activeTabId === tabId
            ? state.tabs.find((t) => t.id !== tabId)?.id || null
            : state.activeTabId,
      }));
    });
  },
}));

// Selector for active tab
export const useActiveTab = () => {
  const tabs = useTabsStore((s) => s.tabs);
  const activeTabId = useTabsStore((s) => s.activeTabId);
  return tabs.find((t) => t.id === activeTabId) || null;
};
