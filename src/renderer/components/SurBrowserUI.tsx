/**
 * SUR Browser Modern UI - Generated with v0 + customizations
 *
 * Modern glassmorphism design with gradient accents
 */

import React, { useState, useEffect } from 'react';
import { useTabsStore, useSlimStore, useSettingsStore, useSearchStore, initializeSearchListeners } from '../store';
import { formatBytes, estimateTokens, estimateCostSaved } from '../store/slim';

// Icons as simple SVG components
const ChevronLeft = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
  </svg>
);

const ChevronRight = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
  </svg>
);

const RotateCw = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
  </svg>
);

const Search = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
  </svg>
);

const Lock = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
  </svg>
);

const Plus = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
  </svg>
);

const X = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
  </svg>
);

const Copy = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
  </svg>
);

const Globe = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
  </svg>
);

const PanelRight = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M15 3v18" />
  </svg>
);

const BarChart = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
  </svg>
);

const Sparkles = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
  </svg>
);

const ExternalLink = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
  </svg>
);

const CheckCircle = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const AlertCircle = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const ArrowLeft = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
  </svg>
);

// Initialize search listeners once
let searchListenersInitialized = false;

// Main SUR Browser Component
export function SurBrowserUI() {
  const tabs = useTabsStore((s) => s.tabs);
  const activeTabId = useTabsStore((s) => s.activeTabId);
  const createTab = useTabsStore((s) => s.createTab);
  const closeTab = useTabsStore((s) => s.closeTab);
  const switchTab = useTabsStore((s) => s.switchTab);
  const navigate = useTabsStore((s) => s.navigate);

  const isSidebarOpen = useSettingsStore((s) => s.sidebarOpen);
  const toggleSidebar = useSettingsStore((s) => s.toggleSidebar);

  const [urlInput, setUrlInput] = useState('');
  const activeTab = tabs.find(t => t.id === activeTabId);

  // Initialize search listeners once
  useEffect(() => {
    if (!searchListenersInitialized) {
      initializeSearchListeners();
      searchListenersInitialized = true;
    }
  }, []);

  useEffect(() => {
    if (activeTab) {
      setUrlInput(activeTab.url);
    }
  }, [activeTab?.url]);

  const handleNavigate = (e: React.FormEvent) => {
    e.preventDefault();
    if (urlInput) {
      navigate(urlInput);
    }
  };

  return (
    <div className="sur-browser-ui">
      {/* Tab Bar */}
      <div className="tab-bar-modern">
        <div className="tabs-container">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              className={`tab-modern ${activeTabId === tab.id ? 'active' : ''}`}
              onClick={() => switchTab(tab.id)}
            >
              {activeTabId === tab.id && <div className="tab-glow" />}
              {tab.favicon ? (
                <img src={tab.favicon} alt="" className="tab-favicon" />
              ) : (
                <Globe className="tab-favicon-placeholder" />
              )}
              <span className="tab-title">{tab.title || 'New Tab'}</span>
              {tab.isLoading && <div className="tab-loading" />}
              <button
                className="tab-close"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(tab.id);
                }}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
        <button className="new-tab-btn" onClick={() => createTab()}>
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Address Bar */}
      <div className="address-bar-modern">
        <div className="nav-buttons">
          <button
            className="nav-btn"
            disabled={!activeTab?.canGoBack}
            onClick={() => activeTabId && window.surBrowser.goBack(activeTabId)}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            className="nav-btn"
            disabled={!activeTab?.canGoForward}
            onClick={() => activeTabId && window.surBrowser.goForward(activeTabId)}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            className="nav-btn"
            onClick={() => activeTabId && window.surBrowser.reload(activeTabId)}
          >
            <RotateCw className={`w-4 h-4 ${activeTab?.isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <form onSubmit={handleNavigate} className="url-input-container">
          <Search className="url-icon" />
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Search or enter URL..."
            className="url-input"
          />
          <Lock className="url-lock" />
        </form>

        <LevelSelector />
        <ConvertButton />

        <button className="sidebar-toggle" onClick={toggleSidebar}>
          <PanelRight className="w-5 h-5" />
        </button>
      </div>

      {/* Main Content */}
      <div className="main-content-modern">
        <div className="browser-viewport">
          {!activeTab || !activeTab.url || activeTab.url === 'about:blank' || activeTab.url === '' ? (
            <WelcomeScreen onNavigate={(url) => navigate(url)} />
          ) : (
            <div className="viewport-placeholder">
              <Globe className="w-12 h-12 text-gray-600" />
              <p className="text-gray-500 mt-2">Browsing: {activeTab.url}</p>
            </div>
          )}
        </div>

        {isSidebarOpen && <SlimViewerPanel />}
      </div>

      {/* Status Bar */}
      <StatusBarModern />
    </div>
  );
}

// Level Selector Component
function LevelSelector() {
  const level = useSlimStore((s) => s.level);
  const setLevel = useSlimStore((s) => s.setLevel);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="level-selector">
      <button className="level-btn" onClick={() => setIsOpen(!isOpen)}>
        <span className="level-value">L{level}</span>
        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {isOpen && (
        <div className="level-dropdown">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => (
            <button
              key={l}
              className={`level-option ${level === l ? 'active' : ''}`}
              onClick={() => {
                setLevel(l);
                setIsOpen(false);
              }}
            >
              L{l}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Convert Button Component
function ConvertButton() {
  const activeTabId = useTabsStore((s) => s.activeTabId);
  const convert = useSlimStore((s) => s.convert);
  const isConverting = useSlimStore((s) => s.isConverting);

  const handleConvert = () => {
    if (activeTabId) {
      convert(activeTabId);
    }
  };

  return (
    <button
      className="convert-btn"
      onClick={handleConvert}
      disabled={isConverting || !activeTabId}
    >
      {isConverting ? (
        <div className="convert-spinner" />
      ) : (
        <>
          <Sparkles className="w-4 h-4" />
          <span>SUR</span>
        </>
      )}
    </button>
  );
}

// Welcome Screen Component
function WelcomeScreen({ onNavigate }: { onNavigate: (url: string) => void }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'navigate' | 'smart'>('smart');

  const {
    query: currentQuery,
    isSearching,
    combinedResults,
    completedConversions,
    totalToConvert,
    error,
    searchAndConvert,
    clearResults,
  } = useSearchStore();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    // Check if it looks like a URL
    const isUrl = searchQuery.includes('.') && !searchQuery.includes(' ');

    if (searchMode === 'navigate' || isUrl) {
      // Direct navigation
      const url = searchQuery.startsWith('http')
        ? searchQuery
        : `https://${searchQuery}`;
      onNavigate(url);
    } else {
      // Smart search with SLIM conversion
      searchAndConvert(searchQuery);
    }
  };

  const handleBackToHome = () => {
    clearResults();
    setSearchQuery('');
  };

  const quickLinks = [
    { name: 'Hacker News', url: 'https://news.ycombinator.com' },
    { name: 'GitHub', url: 'https://github.com' },
    { name: 'Wikipedia', url: 'https://wikipedia.org' },
    { name: 'Reddit', url: 'https://reddit.com' },
  ];

  // Show search results if we have any
  if (combinedResults.length > 0 || isSearching) {
    return (
      <div className="welcome-screen">
        <div className="search-results-header">
          <button className="back-to-home" onClick={handleBackToHome}>
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <div className="search-query-display">
            <Search className="w-4 h-4" />
            <span>"{currentQuery}"</span>
          </div>
          {totalToConvert > 0 && (
            <div className="search-progress">
              <div className="progress-bar">
                <div
                  className="progress-fill"
                  style={{ width: `${(completedConversions / totalToConvert) * 100}%` }}
                />
              </div>
              <span className="progress-text">
                {completedConversions}/{totalToConvert} converted
              </span>
            </div>
          )}
        </div>

        {error && (
          <div className="search-error">
            <AlertCircle className="w-5 h-5" />
            <span>{error}</span>
          </div>
        )}

        <div className="search-results-grid">
          {combinedResults.map((item, index) => (
            <SearchResultCard
              key={item.searchResult.url}
              result={item}
              index={index}
              onNavigate={onNavigate}
            />
          ))}
        </div>

        {isSearching && combinedResults.length === 0 && (
          <div className="search-loading">
            <div className="search-spinner" />
            <span>Searching and converting...</span>
          </div>
        )}
      </div>
    );
  }

  // Default home view
  return (
    <div className="welcome-screen">
      <div className="welcome-header">
        <h1 className="welcome-title">SUR Browser</h1>
        <p className="welcome-subtitle">AI-first browser with SUR/SLIM web representation</p>
        <span className="welcome-version">Version 0.3.5</span>
      </div>

      <form onSubmit={handleSearch} className="welcome-search">
        <Search className="welcome-search-icon" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={searchMode === 'smart' ? "Smart Search: type query and get SLIM results..." : "Enter URL to navigate..."}
          className="welcome-search-input"
        />
        <div className="search-mode-toggle">
          <button
            type="button"
            className={`mode-btn ${searchMode === 'smart' ? 'active' : ''}`}
            onClick={() => setSearchMode('smart')}
            title="Smart Search: Search web and convert to SLIM"
          >
            <Sparkles className="w-4 h-4" />
          </button>
          <button
            type="button"
            className={`mode-btn ${searchMode === 'navigate' ? 'active' : ''}`}
            onClick={() => setSearchMode('navigate')}
            title="Direct Navigation: Go to URL"
          >
            <Globe className="w-4 h-4" />
          </button>
        </div>
      </form>

      <div className="feature-cards">
        <FeatureCard
          icon={<Search className="w-6 h-6" />}
          title="Smart Search"
          description="Search the web and auto-convert results to SLIM format"
          color="purple"
        />
        <FeatureCard
          icon={<Lock className="w-6 h-6" />}
          title="Authenticated Access"
          description="Login to sites and access your personal content"
          color="pink"
        />
        <FeatureCard
          icon={<BarChart className="w-6 h-6" />}
          title="Token Savings"
          description="See real-time compression metrics and cost savings"
          color="indigo"
        />
      </div>

      <div className="quick-links">
        <span className="quick-links-label">Quick Start</span>
        <div className="quick-links-list">
          {quickLinks.map((link) => (
            <button
              key={link.name}
              className="quick-link"
              onClick={() => onNavigate(link.url)}
            >
              {link.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// Search Result Card Component
function SearchResultCard({
  result,
  index,
  onNavigate,
}: {
  result: { searchResult: { title: string; url: string; snippet: string }; conversionResult?: { success: boolean; slim?: { metrics: { originalBytes: number; surBytes: number } }; error?: string }; status: string };
  index: number;
  onNavigate: (url: string) => void;
}) {
  const { searchResult, conversionResult, status } = result;
  const metrics = conversionResult?.slim?.metrics;
  const saved = metrics ? metrics.originalBytes - metrics.surBytes : 0;
  const percentage = metrics ? ((saved / metrics.originalBytes) * 100).toFixed(0) : 0;

  return (
    <div className={`search-result-card ${status}`} style={{ animationDelay: `${index * 0.1}s` }}>
      <div className="result-header">
        <div className="result-status">
          {status === 'completed' && conversionResult?.success && (
            <CheckCircle className="w-4 h-4 text-green-400" />
          )}
          {status === 'error' && <AlertCircle className="w-4 h-4 text-red-400" />}
          {(status === 'pending' || status === 'loading' || status === 'converting') && (
            <div className="result-spinner" />
          )}
        </div>
        <h3 className="result-title">{searchResult.title}</h3>
        <button className="result-open" onClick={() => onNavigate(searchResult.url)}>
          <ExternalLink className="w-4 h-4" />
        </button>
      </div>

      <p className="result-url">{searchResult.url}</p>

      {searchResult.snippet && (
        <p className="result-snippet">{searchResult.snippet}</p>
      )}

      {metrics && (
        <div className="result-metrics">
          <span className="metric">
            {formatBytes(metrics.originalBytes)} → {formatBytes(metrics.surBytes)}
          </span>
          <span className="metric-saved">-{percentage}%</span>
        </div>
      )}

      {conversionResult?.error && (
        <p className="result-error">{conversionResult.error}</p>
      )}
    </div>
  );
}

// Feature Card Component
function FeatureCard({
  icon,
  title,
  description,
  color
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  color: 'purple' | 'pink' | 'indigo';
}) {
  const colorClasses = {
    purple: 'feature-card-purple',
    pink: 'feature-card-pink',
    indigo: 'feature-card-indigo',
  };

  return (
    <div className={`feature-card ${colorClasses[color]}`}>
      <div className="feature-icon">{icon}</div>
      <h3 className="feature-title">{title}</h3>
      <p className="feature-description">{description}</p>
    </div>
  );
}

// SLIM Viewer Panel Component
function SlimViewerPanel() {
  const result = useSlimStore((s) => s.result);
  const level = useSlimStore((s) => s.level);
  const [activeTab, setActiveTab] = useState<'result' | 'metrics' | 'level'>('result');
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (result?.data?.sur) {
      navigator.clipboard.writeText(JSON.stringify(result.data.sur, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="slim-viewer-panel">
      <div className="slim-tabs">
        <button
          className={`slim-tab ${activeTab === 'result' ? 'active' : ''}`}
          onClick={() => setActiveTab('result')}
        >
          Result
        </button>
        <button
          className={`slim-tab ${activeTab === 'metrics' ? 'active' : ''}`}
          onClick={() => setActiveTab('metrics')}
        >
          Metrics
        </button>
        <button
          className={`slim-tab ${activeTab === 'level' ? 'active' : ''}`}
          onClick={() => setActiveTab('level')}
        >
          Level (L{level})
        </button>
      </div>

      <div className="slim-content">
        {activeTab === 'result' && (
          <div className="result-panel">
            {result?.data?.sur ? (
              <>
                <button className="copy-btn" onClick={handleCopy}>
                  <Copy className="w-4 h-4" />
                  {copied ? 'Copied!' : 'Copy'}
                </button>
                <pre className="json-viewer">
                  {JSON.stringify(result.data.sur, null, 2)}
                </pre>
              </>
            ) : (
              <div className="empty-result">
                <div className="empty-icon">📄</div>
                <p>Convert a page to see SUR output</p>
                <span>Navigate to a page and click the SUR button</span>
              </div>
            )}
          </div>
        )}

        {activeTab === 'metrics' && result?.data?.metrics && (
          <MetricsPanel metrics={result.data.metrics} />
        )}

        {activeTab === 'level' && <LevelInfo level={level} />}
      </div>
    </div>
  );
}

// Metrics Panel Component
function MetricsPanel({ metrics }: { metrics: { originalBytes: number; surBytes: number; processingMs: number; compressionRatio: number } }) {
  const saved = metrics.originalBytes - metrics.surBytes;
  const percentage = ((saved / metrics.originalBytes) * 100).toFixed(1);

  return (
    <div className="metrics-panel">
      <div className="metric-card">
        <span className="metric-label">Original Size</span>
        <span className="metric-value">{formatBytes(metrics.originalBytes)}</span>
      </div>
      <div className="metric-card">
        <span className="metric-label">SUR Size</span>
        <span className="metric-value highlight">{formatBytes(metrics.surBytes)}</span>
      </div>
      <div className="metric-card">
        <span className="metric-label">Saved</span>
        <span className="metric-value success">{formatBytes(saved)} ({percentage}%)</span>
      </div>
      <div className="metric-card">
        <span className="metric-label">Processing Time</span>
        <span className="metric-value">{metrics.processingMs}ms</span>
      </div>
      <div className="compression-bar">
        <div className="compression-fill" style={{ width: `${100 - parseFloat(percentage)}%` }} />
      </div>
    </div>
  );
}

// Level Info Component
function LevelInfo({ level }: { level: number }) {
  const levelDescriptions: Record<number, { name: string; description: string }> = {
    0: { name: 'L0 - Minimal', description: 'URL and status only' },
    1: { name: 'L1 - Basic', description: 'Title and description' },
    2: { name: 'L2 - Summary', description: 'AI-generated summary' },
    3: { name: 'L3 - Structure', description: 'Document structure' },
    4: { name: 'L4 - Content', description: 'Main content text' },
    5: { name: 'L5 - Standard', description: 'Balanced content (default)' },
    6: { name: 'L6 - Detailed', description: 'With navigation' },
    7: { name: 'L7 - Complete', description: 'Full content' },
    8: { name: 'L8 - Media', description: 'With media metadata' },
    9: { name: 'L9 - Full', description: 'Everything included' },
  };

  return (
    <div className="level-info">
      {Object.entries(levelDescriptions).map(([l, info]) => (
        <div key={l} className={`level-item ${parseInt(l) === level ? 'active' : ''}`}>
          <span className="level-name">{info.name}</span>
          <span className="level-desc">{info.description}</span>
        </div>
      ))}
    </div>
  );
}

// Status Bar Component
function StatusBarModern() {
  const sessionStats = useSlimStore((s) => s.sessionStats);
  const proxyHealth = useSlimStore((s) => s.proxyHealth);
  const checkHealth = useSlimStore((s) => s.checkHealth);

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 30000);
    return () => clearInterval(interval);
  }, [checkHealth]);

  const tokensSaved = estimateTokens(sessionStats.totalSaved);
  const costSaved = estimateCostSaved(sessionStats.totalSaved);

  return (
    <div className="status-bar-modern">
      <div className="status-stats">
        <span className="status-stat">
          <span className="stat-icon">📄</span>
          {sessionStats.pageCount} page{sessionStats.pageCount !== 1 ? 's' : ''}
        </span>
        <span className="status-stat">
          <span className="stat-icon">🎯</span>
          {tokensSaved.toLocaleString()} tokens saved
        </span>
        <span className="status-stat">
          <span className="stat-icon">💰</span>
          ${costSaved.toFixed(4)} saved
        </span>
      </div>
      <div className={`proxy-indicator ${proxyHealth?.online ? 'online' : 'offline'}`}>
        <span className="proxy-dot" />
        SWR {proxyHealth?.online ? 'Connected' : 'Offline'}
        {proxyHealth?.latencyMs ? ` (${proxyHealth.latencyMs}ms)` : ''}
      </div>
    </div>
  );
}

export default SurBrowserUI;
