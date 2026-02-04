#!/usr/bin/env node
/**
 * Electron starter script that ensures ELECTRON_RUN_AS_NODE is not set.
 * This is necessary because some environments (like pnpm/npm internals)
 * may set this variable, which prevents Electron from running properly.
 */

const { spawn } = require('child_process');
const path = require('path');

// Get the electron binary path
const electronPath = require('electron');

// Create a clean environment without ELECTRON_RUN_AS_NODE
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

console.log(`[start.js] Starting Electron: ${electronPath}`);
console.log(`[start.js] App path: ${process.cwd()}`);

// Spawn electron with clean environment
const electron = spawn(electronPath, ['.'], {
  cwd: path.resolve(__dirname, '..'),
  env,
  stdio: 'inherit',
});

electron.on('error', (err) => {
  console.error('[start.js] Failed to start Electron:', err);
  process.exit(1);
});

electron.on('close', (code) => {
  process.exit(code || 0);
});
