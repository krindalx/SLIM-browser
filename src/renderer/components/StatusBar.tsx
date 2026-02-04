/**
 * StatusBar Component - Bottom status bar
 *
 * Shows session stats and proxy status.
 *
 * @module renderer/components/StatusBar
 */

import React, { useEffect } from 'react';
import { useSlimStore, estimateTokens, estimateCostSaved } from '../store';

export function StatusBar() {
  const sessionStats = useSlimStore((s) => s.sessionStats);
  const proxyHealth = useSlimStore((s) => s.proxyHealth);
  const checkHealth = useSlimStore((s) => s.checkHealth);

  // Check proxy health on mount and periodically
  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 30000); // Every 30 seconds
    return () => clearInterval(interval);
  }, [checkHealth]);

  const tokensSaved = estimateTokens(sessionStats.totalSaved);
  const costSaved = estimateCostSaved(sessionStats.totalSaved);

  return (
    <footer className="status-bar">
      <span className="stat">
        📄 {sessionStats.pageCount} page{sessionStats.pageCount !== 1 ? 's' : ''}
      </span>
      <span className="stat">
        🎯 {tokensSaved.toLocaleString()} tokens saved
      </span>
      <span className="stat">
        💰 ${costSaved.toFixed(4)} saved
      </span>
      <span className={`proxy-status ${proxyHealth?.online ? 'online' : 'offline'}`}>
        {proxyHealth?.online ? '●' : '○'} SWR {proxyHealth?.online ? 'Connected' : 'Offline'}
        {proxyHealth?.latencyMs ? ` (${proxyHealth.latencyMs}ms)` : ''}
      </span>
    </footer>
  );
}

export default StatusBar;
