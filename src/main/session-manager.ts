/**
 * SessionManager - Manages browser sessions and persistence
 *
 * Handles session configuration, cookies, cache, and user agent settings.
 * Sessions are partitioned to allow isolation between different profiles.
 *
 * @module main/session-manager
 */

import { session, Session } from 'electron';

export interface SessionConfig {
  userAgent?: string;
  partition?: string;
  persistCookies?: boolean;
  cacheEnabled?: boolean;
}

const DEFAULT_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const DEFAULT_PARTITION = 'persist:sur-browser';

export class SessionManager {
  private sessions: Map<string, Session> = new Map();
  private defaultConfig: SessionConfig = {
    userAgent: DEFAULT_USER_AGENT,
    partition: DEFAULT_PARTITION,
    persistCookies: true,
    cacheEnabled: true,
  };

  constructor() {
    // Sessions will be lazily initialized when first accessed
    // This avoids calling session.fromPartition() before app is ready
  }

  /**
   * Get or create a session with the given partition
   */
  getSession(partition: string = DEFAULT_PARTITION): Session {
    // Check cache
    if (this.sessions.has(partition)) {
      return this.sessions.get(partition)!;
    }

    // Get or create session
    const sess = partition.startsWith('persist:')
      ? session.fromPartition(partition)
      : session.fromPartition(partition, { cache: true });

    // Configure session
    this.configureSession(sess);

    // Cache and return
    this.sessions.set(partition, sess);
    console.log(`[SessionManager] Created session: ${partition}`);

    return sess;
  }

  /**
   * Configure a session with default settings
   */
  private configureSession(sess: Session): void {
    // Set user agent
    sess.setUserAgent(this.defaultConfig.userAgent || DEFAULT_USER_AGENT);

    // Configure permissions
    sess.setPermissionRequestHandler((webContents, permission, callback) => {
      // Allow safe permissions, deny others
      const allowedPermissions = [
        'clipboard-read',
        'clipboard-write',
        'fullscreen',
        'pointerLock',
      ];

      const deniedPermissions = [
        'notifications',
        'geolocation',
        'media', // camera/microphone
      ];

      if (allowedPermissions.includes(permission)) {
        callback(true);
      } else if (deniedPermissions.includes(permission)) {
        callback(false);
        console.log(`[SessionManager] Denied permission: ${permission}`);
      } else {
        // Default deny unknown permissions
        callback(false);
        console.log(`[SessionManager] Denied unknown permission: ${permission}`);
      }
    });

    // Block known tracking domains (optional enhancement)
    // sess.webRequest.onBeforeRequest({ urls: ['*://tracking.*/*'] }, (details, callback) => {
    //   callback({ cancel: true });
    // });
  }

  /**
   * Update the user agent for all sessions
   */
  setUserAgent(userAgent: string): void {
    this.defaultConfig.userAgent = userAgent;
    for (const sess of this.sessions.values()) {
      sess.setUserAgent(userAgent);
    }
    console.log(`[SessionManager] Updated user agent: ${userAgent.substring(0, 50)}...`);
  }

  /**
   * Clear all data for a session (cookies, cache, storage)
   */
  async clearSession(partition: string = DEFAULT_PARTITION): Promise<void> {
    const sess = this.sessions.get(partition);
    if (!sess) {
      return;
    }

    await sess.clearStorageData();
    await sess.clearCache();
    await sess.clearAuthCache();

    console.log(`[SessionManager] Cleared session: ${partition}`);
  }

  /**
   * Clear only cookies for a session
   */
  async clearCookies(partition: string = DEFAULT_PARTITION, url?: string): Promise<void> {
    const sess = this.sessions.get(partition);
    if (!sess) {
      return;
    }

    if (url) {
      // Clear cookies for specific URL
      const cookies = await sess.cookies.get({ url });
      for (const cookie of cookies) {
        await sess.cookies.remove(url, cookie.name);
      }
    } else {
      // Clear all cookies
      await sess.clearStorageData({ storages: ['cookies'] });
    }

    console.log(`[SessionManager] Cleared cookies for: ${partition}${url ? ` (${url})` : ''}`);
  }

  /**
   * Get all cookies for a session
   */
  async getCookies(partition: string = DEFAULT_PARTITION, filter?: Electron.CookiesGetFilter): Promise<Electron.Cookie[]> {
    const sess = this.sessions.get(partition);
    if (!sess) {
      return [];
    }

    return sess.cookies.get(filter || {});
  }

  /**
   * Set a cookie
   */
  async setCookie(partition: string = DEFAULT_PARTITION, cookie: Electron.CookiesSetDetails): Promise<void> {
    const sess = this.sessions.get(partition);
    if (!sess) {
      throw new Error(`Session not found: ${partition}`);
    }

    await sess.cookies.set(cookie);
  }

  /**
   * Get cache size for a session
   */
  async getCacheSize(partition: string = DEFAULT_PARTITION): Promise<number> {
    const sess = this.sessions.get(partition);
    if (!sess) {
      return 0;
    }

    return sess.getCacheSize();
  }

  /**
   * Clear cache for a session
   */
  async clearCache(partition: string = DEFAULT_PARTITION): Promise<void> {
    const sess = this.sessions.get(partition);
    if (!sess) {
      return;
    }

    await sess.clearCache();
    console.log(`[SessionManager] Cleared cache for: ${partition}`);
  }

  /**
   * Enable/disable cache for a session
   */
  setCacheEnabled(enabled: boolean, partition: string = DEFAULT_PARTITION): void {
    this.defaultConfig.cacheEnabled = enabled;
    // Note: Electron doesn't have a direct API to disable cache
    // This would require using webRequest to set Cache-Control headers
    console.log(`[SessionManager] Cache ${enabled ? 'enabled' : 'disabled'} for: ${partition}`);
  }

  /**
   * Get session stats
   */
  async getSessionStats(partition: string = DEFAULT_PARTITION): Promise<{
    cacheSize: number;
    cookieCount: number;
  }> {
    const sess = this.sessions.get(partition);
    if (!sess) {
      return { cacheSize: 0, cookieCount: 0 };
    }

    const [cacheSize, cookies] = await Promise.all([
      sess.getCacheSize(),
      sess.cookies.get({}),
    ]);

    return {
      cacheSize,
      cookieCount: cookies.length,
    };
  }

  /**
   * Create an isolated session for specific operations
   * (e.g., incognito-like browsing)
   */
  createIsolatedSession(name: string): Session {
    const partition = `isolated:${name}:${Date.now()}`;
    const sess = session.fromPartition(partition, { cache: false });

    this.configureSession(sess);
    this.sessions.set(partition, sess);

    console.log(`[SessionManager] Created isolated session: ${partition}`);
    return sess;
  }

  /**
   * Destroy an isolated session
   */
  async destroyIsolatedSession(partition: string): Promise<void> {
    if (!partition.startsWith('isolated:')) {
      throw new Error('Can only destroy isolated sessions');
    }

    const sess = this.sessions.get(partition);
    if (sess) {
      await sess.clearStorageData();
      this.sessions.delete(partition);
      console.log(`[SessionManager] Destroyed isolated session: ${partition}`);
    }
  }

  /**
   * Get the default partition name
   */
  getDefaultPartition(): string {
    return DEFAULT_PARTITION;
  }

  /**
   * Cleanup all sessions
   */
  async destroy(): Promise<void> {
    // Clear isolated sessions
    for (const [partition, sess] of this.sessions) {
      if (partition.startsWith('isolated:')) {
        await sess.clearStorageData();
      }
    }
    this.sessions.clear();
    console.log('[SessionManager] Destroyed all sessions');
  }
}

// Export singleton instance
export const sessionManager = new SessionManager();
