/**
 * SUR Browser - Main Process Entry Point
 *
 * Creates the main window and initializes all core components:
 * - BrowserViewPool for tab management
 * - SessionManager for session/cookie handling
 * - IPC handlers for renderer communication
 * - SLIMClient for SWR Proxy integration
 *
 * @module main/index
 */

// Load environment variables from .env file FIRST
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load .env from the app root (two levels up from dist/main)
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { app, BrowserWindow } from 'electron';
import { registerIPCHandlers, cleanupIPCHandlers } from './ipc-handlers.js';

// Keep a reference to the window to prevent garbage collection
let mainWindow: BrowserWindow | null = null;

// Check dev mode at runtime (after app is initialized)
// Only use dev server if explicitly set via NODE_ENV
function isDev(): boolean {
  return process.env.NODE_ENV === 'development';
}

/**
 * Create the main application window
 */
function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'SUR Browser',
    backgroundColor: '#1a1a2e',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, '../preload/index.js'),
      // Security settings
      sandbox: true,
      webSecurity: true,
    },
    // Remove default menu bar on Windows/Linux
    autoHideMenuBar: true,
    // Show window when ready to avoid white flash
    show: false,
  });

  // Register IPC handlers with the main window
  registerIPCHandlers(mainWindow);

  // Load the app
  if (isDev()) {
    // In development, load from Vite dev server
    mainWindow.loadURL('http://localhost:5173');
    // DevTools can be opened manually with F12 or Ctrl+Shift+I
  } else {
    // In production/normal mode, load from built files
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  // Optional: Open DevTools with F12 or Ctrl+Shift+I
  mainWindow.webContents.on('before-input-event', (_event, input) => {
    if (input.key === 'F12' || (input.control && input.shift && input.key === 'I')) {
      mainWindow?.webContents.toggleDevTools();
    }
  });

  // Show window when ready
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    console.log('[SUR-BROWSER] Window ready');
  });

  // Handle window close
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Log when content is loaded
  mainWindow.webContents.on('did-finish-load', () => {
    console.log('[SUR-BROWSER] Renderer loaded');
  });

  // Handle crashes
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[SUR-BROWSER] Renderer crashed:', details.reason);
    if (details.reason === 'crashed') {
      // Optionally reload the window
      mainWindow?.webContents.reload();
    }
  });
}

// =========================================================================
// App Lifecycle
// =========================================================================

app.whenReady().then(() => {
  console.log('[SUR-BROWSER] Starting...');
  console.log(`[SUR-BROWSER] Mode: ${isDev() ? 'development' : 'production'}`);
  console.log(`[SUR-BROWSER] Electron: ${process.versions.electron}`);
  console.log(`[SUR-BROWSER] Chrome: ${process.versions.chrome}`);

  createWindow();

  // macOS: re-create window when clicking dock icon
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Quit when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Cleanup before quit
app.on('before-quit', () => {
  console.log('[SUR-BROWSER] Shutting down...');
  cleanupIPCHandlers();
});

// Handle unhandled errors
process.on('uncaughtException', (error) => {
  console.error('[SUR-BROWSER] Uncaught exception:', error);
});

process.on('unhandledRejection', (reason) => {
  console.error('[SUR-BROWSER] Unhandled rejection:', reason);
});
