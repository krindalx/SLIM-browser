/**
 * SLIMViewer Component - Displays SUR conversion results
 *
 * Shows the JSON result with syntax highlighting and metrics.
 *
 * @module renderer/components/SLIMViewer
 */

import React, { useState } from 'react';
import {
  useSlimStore,
  formatBytes,
  estimateTokens,
  estimateCostSaved,
} from '../store';

// JSON syntax highlighter
function JsonHighlight({ data }: { data: unknown }) {
  const json = JSON.stringify(data, null, 2);

  // Basic syntax highlighting with regex
  const highlighted = json
    .replace(/"([^"]+)":/g, '<span class="json-key">"$1"</span>:')
    .replace(/: "([^"]+)"/g, ': <span class="json-string">"$1"</span>')
    .replace(/: (\d+\.?\d*)/g, ': <span class="json-number">$1</span>')
    .replace(/: (true|false)/g, ': <span class="json-boolean">$1</span>')
    .replace(/: null/g, ': <span class="json-null">null</span>');

  return (
    <pre
      className="json-viewer"
      dangerouslySetInnerHTML={{ __html: highlighted }}
    />
  );
}

// Metrics panel
function MetricsPanel() {
  const result = useSlimStore((s) => s.result);
  const sessionStats = useSlimStore((s) => s.sessionStats);

  if (!result?.success || !result.data) {
    return (
      <div className="metrics-empty">
        <p>Convert a page to see metrics</p>
      </div>
    );
  }

  const { metrics } = result.data;
  const saved = metrics.originalBytes - metrics.surBytes;
  const savedPercent = ((saved / metrics.originalBytes) * 100).toFixed(1);

  return (
    <div className="metrics-content">
      {/* Current page */}
      <div className="metrics-section">
        <h4>Current Page</h4>
        <div className="metrics-grid">
          <div className="metric">
            <span className="metric-label">Original</span>
            <span className="metric-value">{formatBytes(metrics.originalBytes)}</span>
          </div>
          <div className="metric">
            <span className="metric-label">SUR</span>
            <span className="metric-value">{formatBytes(metrics.surBytes)}</span>
          </div>
          <div className="metric highlight">
            <span className="metric-label">Saved</span>
            <span className="metric-value">{savedPercent}%</span>
          </div>
          <div className="metric">
            <span className="metric-label">Time</span>
            <span className="metric-value">{metrics.processingMs}ms</span>
          </div>
        </div>

        {/* Compression bar */}
        <div className="compression-bar">
          <div
            className="compression-fill"
            style={{ width: `${100 - parseFloat(savedPercent)}%` }}
          />
          <span className="compression-label">
            {formatBytes(metrics.surBytes)} / {formatBytes(metrics.originalBytes)}
          </span>
        </div>
      </div>

      {/* Session totals */}
      <div className="metrics-section">
        <h4>Session Totals</h4>
        <div className="metrics-grid">
          <div className="metric">
            <span className="metric-label">Pages</span>
            <span className="metric-value">{sessionStats.pageCount}</span>
          </div>
          <div className="metric">
            <span className="metric-label">Tokens Saved</span>
            <span className="metric-value">
              ~{estimateTokens(sessionStats.totalSaved).toLocaleString()}
            </span>
          </div>
          <div className="metric highlight">
            <span className="metric-label">Est. Cost Saved</span>
            <span className="metric-value">
              ${estimateCostSaved(sessionStats.totalSaved).toFixed(4)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// Level info
const LEVEL_INFO: Record<number, { name: string; color: string }> = {
  0: { name: 'CAPS', color: '#888' },
  1: { name: 'META', color: '#888' },
  2: { name: 'NAV', color: '#888' },
  3: { name: 'INDEX', color: '#4ade80' },
  4: { name: 'SUMMARY', color: '#4ade80' },
  5: { name: 'CONTENT', color: '#60a5fa' },
  6: { name: 'STRUCT', color: '#60a5fa' },
  7: { name: 'STRUCT_FULL', color: '#a78bfa' },
  8: { name: 'MEDIA_META', color: '#f97316' },
  9: { name: 'MEDIA_DESC', color: '#f97316' },
};

// Level selector panel
function LevelPanel() {
  const level = useSlimStore((s) => s.level);
  const setLevel = useSlimStore((s) => s.setLevel);

  return (
    <div className="level-panel-content">
      <div className="level-buttons">
        {Object.entries(LEVEL_INFO).map(([l, info]) => (
          <button
            key={l}
            className={`level-btn ${Number(l) === level ? 'active' : ''}`}
            onClick={() => setLevel(Number(l))}
            style={{
              borderColor: Number(l) === level ? info.color : 'transparent',
            }}
          >
            L{l}
            <span className="level-name">{info.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// Main component
export function SLIMViewer() {
  const result = useSlimStore((s) => s.result);
  const isConverting = useSlimStore((s) => s.isConverting);
  const error = useSlimStore((s) => s.error);
  const level = useSlimStore((s) => s.level);

  const [activePanel, setActivePanel] = useState<'result' | 'metrics' | 'level'>('result');
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (result?.data?.sur) {
      await navigator.clipboard.writeText(JSON.stringify(result.data.sur, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="slim-viewer">
      {/* Panel tabs */}
      <div className="slim-tabs">
        <button
          className={activePanel === 'result' ? 'active' : ''}
          onClick={() => setActivePanel('result')}
        >
          Result
        </button>
        <button
          className={activePanel === 'metrics' ? 'active' : ''}
          onClick={() => setActivePanel('metrics')}
        >
          Metrics
        </button>
        <button
          className={activePanel === 'level' ? 'active' : ''}
          onClick={() => setActivePanel('level')}
        >
          Level (L{level})
        </button>
      </div>

      {/* Panel content */}
      <div className="slim-content">
        {activePanel === 'result' && (
          <div className="result-panel">
            {isConverting && (
              <div className="converting-state">
                <span className="spinner">⟳</span>
                <p>Converting...</p>
              </div>
            )}

            {error && (
              <div className="error-state">
                <span className="error-icon">⚠️</span>
                <p>{error}</p>
              </div>
            )}

            {!isConverting && !error && result?.success && result.data && (
              <>
                <div className="result-header">
                  <span className="result-level">
                    L{level} - {LEVEL_INFO[level]?.name}
                  </span>
                  <button className="copy-btn" onClick={handleCopy}>
                    {copied ? '✓ Copied' : '📋 Copy'}
                  </button>
                </div>
                <JsonHighlight data={result.data.sur} />
              </>
            )}

            {!isConverting && !error && !result && (
              <div className="empty-state">
                <span className="empty-icon">📄</span>
                <p>Convert a page to see SUR output</p>
                <p className="hint">Navigate to a page and click the SUR button</p>
              </div>
            )}
          </div>
        )}

        {activePanel === 'metrics' && <MetricsPanel />}
        {activePanel === 'level' && <LevelPanel />}
      </div>
    </div>
  );
}

export default SLIMViewer;
