/**
 * Settings Store - Zustand store for app settings
 *
 * Manages user preferences and app configuration.
 *
 * @module renderer/store/settings
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SettingsState {
  // SWR Proxy
  proxyUrl: string;

  // UI
  sidebarOpen: boolean;
  sidebarWidth: number;

  // Defaults
  defaultLevel: number;

  // Theme
  theme: 'dark' | 'light';

  // Actions
  setProxyUrl: (url: string) => void;
  setSidebarOpen: (open: boolean) => void;
  setSidebarWidth: (width: number) => void;
  setDefaultLevel: (level: number) => void;
  setTheme: (theme: 'dark' | 'light') => void;
  toggleSidebar: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      proxyUrl: 'http://localhost:9600',
      sidebarOpen: true,
      sidebarWidth: 400,
      defaultLevel: 5,
      theme: 'dark',

      setProxyUrl: (proxyUrl) => set({ proxyUrl }),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      setSidebarWidth: (sidebarWidth) => set({ sidebarWidth }),
      setDefaultLevel: (defaultLevel) => set({ defaultLevel }),
      setTheme: (theme) => set({ theme }),
      toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
    }),
    {
      name: 'sur-browser-settings',
    }
  )
);
