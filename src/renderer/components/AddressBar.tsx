/**
 * AddressBar Component - URL input and navigation controls
 *
 * Handles URL navigation, back/forward, reload, and SLIM conversion trigger.
 *
 * @module renderer/components/AddressBar
 */

import React, { useState, useEffect, useCallback, KeyboardEvent } from 'react';
import { useTabsStore, useActiveTab, useSlimStore, useSettingsStore } from '../store';

export function AddressBar() {
  const activeTab = useActiveTab();
  const navigate = useTabsStore((s) => s.navigate);
  const goBack = useTabsStore((s) => s.goBack);
  const goForward = useTabsStore((s) => s.goForward);
  const reload = useTabsStore((s) => s.reload);
  const stop = useTabsStore((s) => s.stop);

  const convert = useSlimStore((s) => s.convert);
  const isConverting = useSlimStore((s) => s.isConverting);
  const level = useSlimStore((s) => s.level);
  const setLevel = useSlimStore((s) => s.setLevel);

  const toggleSidebar = useSettingsStore((s) => s.toggleSidebar);

  const [inputValue, setInputValue] = useState('');

  // Sync input with active tab URL
  useEffect(() => {
    if (activeTab?.url && activeTab.url !== 'about:blank') {
      setInputValue(activeTab.url);
    } else {
      setInputValue('');
    }
  }, [activeTab?.url]);

  const handleNavigate = useCallback(() => {
    if (inputValue.trim()) {
      navigate(inputValue.trim());
    }
  }, [inputValue, navigate]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleNavigate();
    }
    if (e.key === 'Escape') {
      // Reset to current URL
      if (activeTab?.url) {
        setInputValue(activeTab.url);
      }
    }
  };

  const handleConvert = () => {
    if (activeTab) {
      convert(activeTab.id);
    }
  };

  const isSecure = activeTab?.url?.startsWith('https://');
  const isLoading = activeTab?.isLoading ?? false;

  return (
    <div className="address-bar">
      {/* Navigation buttons */}
      <div className="nav-buttons">
        <button
          onClick={goBack}
          disabled={!activeTab?.canGoBack}
          title="Back (Alt+Left)"
        >
          ←
        </button>
        <button
          onClick={goForward}
          disabled={!activeTab?.canGoForward}
          title="Forward (Alt+Right)"
        >
          →
        </button>
        <button
          onClick={isLoading ? stop : reload}
          title={isLoading ? 'Stop loading' : 'Reload (Ctrl+R)'}
        >
          {isLoading ? '✕' : '↻'}
        </button>
      </div>

      {/* URL input */}
      <div className="url-input-container">
        <span className="security-icon" title={isSecure ? 'Secure connection' : 'Not secure'}>
          {isSecure ? '🔒' : '🔓'}
        </span>
        <input
          type="text"
          className="url-input"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Enter URL or search query..."
          spellCheck={false}
        />
        {isLoading && <span className="loading-indicator">⟳</span>}
      </div>

      {/* Level selector */}
      <select
        className="level-select"
        value={level}
        onChange={(e) => setLevel(Number(e.target.value))}
        title="SLIM Level"
      >
        <option value={0}>L0</option>
        <option value={1}>L1</option>
        <option value={2}>L2</option>
        <option value={3}>L3</option>
        <option value={4}>L4</option>
        <option value={5}>L5</option>
        <option value={6}>L6</option>
        <option value={7}>L7</option>
        <option value={8}>L8</option>
        <option value={9}>L9</option>
      </select>

      {/* Convert button */}
      <button
        className="convert-btn"
        onClick={handleConvert}
        disabled={!activeTab || isConverting}
        title="Convert to SUR (Ctrl+Shift+S)"
      >
        {isConverting ? '⟳' : '🔄'} SUR
      </button>

      {/* Sidebar toggle */}
      <button
        className="sidebar-toggle"
        onClick={toggleSidebar}
        title="Toggle sidebar"
      >
        ⧉
      </button>
    </div>
  );
}

export default AddressBar;
