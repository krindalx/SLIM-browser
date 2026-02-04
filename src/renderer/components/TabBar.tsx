/**
 * TabBar Component - Browser tab management
 *
 * Displays tabs and handles tab operations.
 *
 * @module renderer/components/TabBar
 */

import React from 'react';
import { useTabsStore, type TabInfo } from '../store';

interface TabItemProps {
  tab: TabInfo;
  isActive: boolean;
  onSelect: () => void;
  onClose: (e: React.MouseEvent) => void;
}

function TabItem({ tab, isActive, onSelect, onClose }: TabItemProps) {
  return (
    <div
      className={`tab ${isActive ? 'active' : ''}`}
      onClick={onSelect}
      title={tab.url}
    >
      {tab.isLoading ? (
        <span className="tab-icon loading">⟳</span>
      ) : tab.favicon ? (
        <img src={tab.favicon} alt="" className="tab-favicon" />
      ) : (
        <span className="tab-icon">🌐</span>
      )}
      <span className="tab-title">{tab.title || 'New Tab'}</span>
      <button
        className="tab-close"
        onClick={onClose}
        title="Close tab"
      >
        ×
      </button>
    </div>
  );
}

export function TabBar() {
  const tabs = useTabsStore((s) => s.tabs);
  const activeTabId = useTabsStore((s) => s.activeTabId);
  const switchTab = useTabsStore((s) => s.switchTab);
  const closeTab = useTabsStore((s) => s.closeTab);
  const createTab = useTabsStore((s) => s.createTab);

  const handleClose = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation();
    closeTab(tabId);
  };

  return (
    <div className="tab-bar">
      <div className="tabs-container">
        {tabs.map((tab) => (
          <TabItem
            key={tab.id}
            tab={tab}
            isActive={tab.id === activeTabId}
            onSelect={() => switchTab(tab.id)}
            onClose={(e) => handleClose(e, tab.id)}
          />
        ))}
      </div>
      <button
        className="new-tab-btn"
        onClick={() => createTab()}
        title="New Tab (Ctrl+T)"
      >
        +
      </button>
    </div>
  );
}

export default TabBar;
