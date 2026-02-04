/**
 * Store Index - Re-exports all Zustand stores
 *
 * @module renderer/store
 */

export { useTabsStore, useActiveTab } from './tabs';
export type { TabInfo } from './tabs';

export {
  useSlimStore,
  formatBytes,
  estimateTokens,
  estimateCostSaved,
} from './slim';
export type {
  ConversionResult,
  ConversionMetrics,
  HealthStatus,
} from './slim';

export { useSettingsStore } from './settings';

export { useSearchStore, initializeSearchListeners } from './search';
export type {
  SearchResult,
  BackgroundConversionResult,
  SearchConvertResult,
} from './search';
