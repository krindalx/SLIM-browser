/**
 * SUR Assistant UI - Hybrid 3-panel interface with Dual View
 *
 * Layout:
 * - Left: Chat panel for AI interaction
 * - Center: Dual View (Agent View + Human View)
 * - Right: SUR Sources panel
 *
 * The center panel shows what AI sees (SUR) vs what humans see (website)
 */

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { LanguageSelector } from './LanguageSelector';
import { ApiKeySetup, getStoredApiKey, isApiKeyConfigured } from './ApiKeySetup';
import { SURGraphExplorer } from './SURGraphExplorer';

// ============================================
// TYPES
// ============================================

interface UsedSource {
  url: string;
  title: string;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sourcesCount?: number;
  usedSources?: UsedSource[];
  timestamp: Date;
}

// Extended SUR structure for display (matching actual SUR v2.0 format)
interface SURUnitSummary {
  summary?: string;
  word_count?: number;
  entities?: string[];
  key_facts?: string[];
}

interface SURUnitContent extends SURUnitSummary {
  text?: string;
  quotes?: string[];
}

interface SURContent {
  sur_version?: string;
  meta?: {
    title?: string;
    description?: string;
    keywords?: string[];
    content_type?: string;
  };
  // L4: Summary is a dictionary keyed by unit ID
  summary?: Record<string, SURUnitSummary>;
  // L5: Content is a dictionary keyed by unit ID
  content?: Record<string, SURUnitContent>;
  links?: Array<{ text?: string; href?: string }>;
  index?: { units?: Array<{ id?: string; label?: string; kind?: string }> };
}

interface ExtractedHeadline {
  text: string;
  url?: string;
}

interface SURSource {
  id: string;
  url: string;
  title: string;
  originalBytes: number;
  surBytes: number;
  sur: unknown;
  fetchedAt: Date;
  usageCount: number;
  extractedHeadlines?: ExtractedHeadline[];
}

// Captured DOM result from live page
interface CapturedDOMResult {
  tabId: string;
  url: string;
  title: string;
  success: boolean;
  sur?: {
    sur: unknown;
    metrics: {
      originalBytes: number;
      surBytes: number;
      processingMs: number;
      compressionRatio: number;
    };
  };
  error?: string;
  captureTime?: number;
}

interface TabInfo {
  id: string;
  url: string;
  title: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
}

// ============================================
// ICONS
// ============================================

const SendIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="m22 2-7 20-4-9-9-4Z" />
    <path d="M22 2 11 13" />
  </svg>
);

const ChevronIcon = ({ expanded }: { expanded: boolean }) => (
  <svg
    className={`sur-card-chevron ${expanded ? 'expanded' : ''}`}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
);

const CopyIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <rect width="14" height="14" x="8" y="8" rx="2" />
    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
  </svg>
);

const BackIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="m15 18-6-6 6-6" />
  </svg>
);

const ForwardIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="m9 18 6-6-6-6" />
  </svg>
);

const RefreshIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
    <path d="M16 21h5v-5" />
  </svg>
);

const NewSearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
    <line x1="11" y1="8" x2="11" y2="14" />
    <line x1="8" y1="11" x2="14" y2="11" />
  </svg>
);

const ExternalLinkIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" x2="21" y1="14" y2="3" />
  </svg>
);

const RobotIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="3" y="11" width="18" height="10" rx="2" />
    <circle cx="12" cy="5" r="2" />
    <path d="M12 7v4" />
    <line x1="8" y1="16" x2="8" y2="16" />
    <line x1="16" y1="16" x2="16" y2="16" />
  </svg>
);

const EyeIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const SplitIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <line x1="12" y1="3" x2="12" y2="21" />
  </svg>
);

const GraphIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="5" cy="6" r="3" />
    <circle cx="19" cy="6" r="3" />
    <circle cx="12" cy="18" r="3" />
    <line x1="8" y1="6" x2="16" y2="6" />
    <line x1="6.5" y1="8.5" x2="10.5" y2="15.5" />
    <line x1="17.5" y1="8.5" x2="13.5" y2="15.5" />
  </svg>
);

// ============================================
// SOCIAL MEDIA ICONS
// ============================================

const XIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const FacebookIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
  </svg>
);

const InstagramIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
  </svg>
);

const TikTokIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
  </svg>
);

const LinkedInIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
  </svg>
);

// Social media quick access data
const SOCIAL_LINKS = [
  { name: 'X', icon: XIcon, url: 'https://x.com', color: '#000000' },
  { name: 'Facebook', icon: FacebookIcon, url: 'https://facebook.com', color: '#1877F2' },
  { name: 'Instagram', icon: InstagramIcon, url: 'https://instagram.com', color: '#E4405F' },
  { name: 'TikTok', icon: TikTokIcon, url: 'https://tiktok.com', color: '#000000' },
  { name: 'LinkedIn', icon: LinkedInIcon, url: 'https://linkedin.com', color: '#0A66C2' },
];

// ============================================
// THEME ICONS
// ============================================

const SunIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2" />
    <path d="M12 20v2" />
    <path d="m4.93 4.93 1.41 1.41" />
    <path d="m17.66 17.66 1.41 1.41" />
    <path d="M2 12h2" />
    <path d="M20 12h2" />
    <path d="m6.34 17.66-1.41 1.41" />
    <path d="m19.07 4.93-1.41 1.41" />
  </svg>
);

const MoonIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
  </svg>
);

// ============================================
// VOICE INPUT ICON
// ============================================

const MicrophoneIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
    <line x1="12" x2="12" y1="19" y2="22" />
  </svg>
);

const MicrophoneOffIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="2" x2="22" y1="2" y2="22" />
    <path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" />
    <path d="M5 10v2a7 7 0 0 0 12 5" />
    <path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" />
    <path d="M9 9v3a3 3 0 0 0 5.12 2.12" />
    <line x1="12" x2="12" y1="19" y2="22" />
  </svg>
);

// ============================================
// SHARE ICON
// ============================================

const ShareIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <line x1="8.59" x2="15.42" y1="13.51" y2="17.49" />
    <line x1="15.41" x2="8.59" y1="6.51" y2="10.49" />
  </svg>
);

// ============================================
// HISTORY ICON
// ============================================

const HistoryIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <path d="M12 7v5l4 2" />
  </svg>
);

const CloseIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);

const TrashIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 6h18" />
    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
  </svg>
);

// ============================================
// AI FEATURE ICONS
// ============================================

const SparklesIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
    <path d="M5 3v4" />
    <path d="M19 17v4" />
    <path d="M3 5h4" />
    <path d="M17 19h4" />
  </svg>
);

// ============================================
// ENTERPRISE STATUS ICONS (Professional SVG)
// ============================================

const SearchingIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.35-4.35" />
  </svg>
);

const ConvertingIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="spin-icon">
    <path d="M12 2v4" />
    <path d="m16.2 7.8 2.9-2.9" />
    <path d="M18 12h4" />
    <path d="m16.2 16.2 2.9 2.9" />
    <path d="M12 18v4" />
    <path d="m4.9 19.1 2.9-2.9" />
    <path d="M2 12h4" />
    <path d="m4.9 4.9 2.9 2.9" />
  </svg>
);

const AnalyzingIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <path d="M12 16v-4" />
    <path d="M12 8h.01" />
    <path d="m9 9 3 3 3-3" opacity="0.5" />
  </svg>
);

const GeneratingIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v3" />
    <path d="M18.5 5.5l-2.1 2.1" />
    <path d="M21 12h-3" />
    <path d="M18.5 18.5l-2.1-2.1" />
    <path d="M12 21v-3" />
    <path d="M5.5 18.5l2.1-2.1" />
    <path d="M3 12h3" />
    <path d="M5.5 5.5l2.1 2.1" />
  </svg>
);

const UsingContextIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
    <path d="m9 10 2 2 4-4" />
  </svg>
);

const DirectCaptureIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="18" height="12" x="3" y="4" rx="2" ry="2" />
    <line x1="2" x2="22" y1="20" y2="20" />
    <path d="M12 12V8" />
    <path d="m9 11 3 3 3-3" />
  </svg>
);

const DeepDiveIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.35-4.35" />
    <path d="M11 8v6" />
    <path d="M8 11h6" />
  </svg>
);

const DoneIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

const ErrorStatusIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <line x1="15" x2="9" y1="9" y2="15" />
    <line x1="9" x2="15" y1="9" y2="15" />
  </svg>
);

const TokensSavedIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <path d="M16 8l-8 8" />
    <path d="M8 8h8v8" />
  </svg>
);

const PagesIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14,2 14,8 20,8" />
  </svg>
);

const SavingsIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" x2="12" y1="2" y2="22" />
    <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
  </svg>
);

const SourceLinkIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </svg>
);

const ProcessingIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="spin-icon">
    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
  </svg>
);

// ============================================
// UTILITY FUNCTIONS
// ============================================

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

function generateId(): string {
  return Math.random().toString(36).substring(2, 11);
}

function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// ============================================
// MAIN COMPONENT
// ============================================

export function SURAssistantUI() {
  const { t } = useTranslation();

  const [messages, setMessages] = useState<Message[]>([]);
  const [sources, setSources] = useState<SURSource[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [conversationId] = useState(() => generateUUID());
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Browser state
  const [activeTab, setActiveTab] = useState<TabInfo | null>(null);
  const [browserUrl, setBrowserUrl] = useState('');
  const browserPanelRef = useRef<HTMLDivElement>(null);

  // Dual view state
  const [showDualView, setShowDualView] = useState(true);
  const [selectedSource, setSelectedSource] = useState<SURSource | null>(null);

  // Live DOM capture state (automatic sync from browser)
  const [liveCapture, setLiveCapture] = useState<CapturedDOMResult | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);

  // Track if user clicked a source (to prioritize cached SUR over live capture)
  const [showCachedSource, setShowCachedSource] = useState(false);

  // Chat status state for showing progress steps
  const [chatStatus, setChatStatus] = useState<{
    step: string;
    message: string;
    detail?: string;
  } | null>(null);

  // API Key state
  const [showApiKeySetup, setShowApiKeySetup] = useState(false);
  const [apiKeyConfigured, setApiKeyConfigured] = useState(false);

  // Graph explorer state
  const [showGraphExplorer, setShowGraphExplorer] = useState(false);

  // Theme state (dark/light)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('sur-theme');
      return (saved as 'dark' | 'light') || 'dark';
    }
    return 'dark';
  });

  // Voice input state
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  // Search history state
  interface HistoryItem {
    id: string;
    query: string;
    timestamp: Date;
    sourcesCount: number;
  }
  const [searchHistory, setSearchHistory] = useState<HistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  // Load history from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('sur-search-history');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setSearchHistory(parsed.map((item: HistoryItem) => ({
          ...item,
          timestamp: new Date(item.timestamp)
        })));
      } catch (e) {
        console.error('[History] Failed to parse saved history:', e);
      }
    }
  }, []);

  // Save history to localStorage
  const saveHistory = (history: HistoryItem[]) => {
    localStorage.setItem('sur-search-history', JSON.stringify(history));
  };

  // Add search to history
  const addToHistory = (query: string, sourcesCount: number) => {
    const newItem: HistoryItem = {
      id: generateId(),
      query,
      timestamp: new Date(),
      sourcesCount
    };
    const updated = [newItem, ...searchHistory.filter(h => h.query !== query)].slice(0, 20);
    setSearchHistory(updated);
    saveHistory(updated);
  };

  // Clear history
  const clearHistory = () => {
    setSearchHistory([]);
    localStorage.removeItem('sur-search-history');
  };

  // Repeat search from history
  const repeatSearch = (query: string) => {
    setInput(query);
    setShowHistory(false);
  };

  // Initialize theme on mount
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('sur-theme', theme);
  }, [theme]);

  // Toggle theme function
  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  // Initialize speech recognition
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      setSpeechSupported(true);
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'it-IT'; // Will be updated based on current language

      recognition.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map(result => result[0].transcript)
          .join('');
        setInput(transcript);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.onerror = (event) => {
        console.error('[Voice] Recognition error:', event.error);
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    }
  }, []);

  // Toggle voice listening
  const toggleVoiceInput = () => {
    if (!recognitionRef.current) return;

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      // Update language based on current i18n language
      const langMap: Record<string, string> = {
        en: 'en-US',
        it: 'it-IT',
        fr: 'fr-FR',
        de: 'de-DE',
        es: 'es-ES',
        zh: 'zh-CN',
      };
      const currentLang = localStorage.getItem('i18nextLng') || 'en';
      recognitionRef.current.lang = langMap[currentLang] || 'en-US';

      recognitionRef.current.start();
      setIsListening(true);
    }
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Ctrl/Cmd + N: New search
      if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
        e.preventDefault();
        handleNewSearch();
      }
      // Escape: Close modals
      if (e.key === 'Escape') {
        if (showGraphExplorer) {
          setShowGraphExplorer(false);
        } else if (showApiKeySetup && apiKeyConfigured) {
          setShowApiKeySetup(false);
        }
      }
      // Ctrl/Cmd + Shift + T: Toggle theme
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'T') {
        e.preventDefault();
        toggleTheme();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [showGraphExplorer, showApiKeySetup, apiKeyConfigured]);

  // Check API key on mount and restore from localStorage if available
  useEffect(() => {
    const checkAndRestoreApiKey = async () => {
      const storedKey = getStoredApiKey();
      if (storedKey) {
        // Try to set the stored key in the main process
        try {
          const isValid = await window.surBrowser.setApiKey(storedKey);
          if (isValid) {
            setApiKeyConfigured(true);
            console.log('[ApiKey] Restored from localStorage');
          } else {
            // Key is invalid, show setup
            setShowApiKeySetup(true);
          }
        } catch (error) {
          console.error('[ApiKey] Error restoring key:', error);
          setShowApiKeySetup(true);
        }
      } else {
        // No stored key, show setup
        setShowApiKeySetup(true);
      }
    };
    checkAndRestoreApiKey();
  }, []);

  // Handle API key set
  const handleApiKeySet = (key: string) => {
    setApiKeyConfigured(true);
    setShowApiKeySetup(false);
    console.log('[ApiKey] Key configured successfully');
  };

  // Initialize welcome message with translation
  useEffect(() => {
    if (messages.length === 0) {
      setMessages([{
        id: '1',
        role: 'assistant',
        content: t('chat.welcomeMessage'),
        timestamp: new Date(),
      }]);
    }
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-context: track if user is asking about existing sources
  const hasLoadedSources = sources.length > 0;

  // Detect if message is a follow-up question about existing sources
  const isFollowUpQuestion = useCallback((message: string): boolean => {
    if (!hasLoadedSources) return false;

    const lowerMsg = message.toLowerCase().trim();

    // Follow-up indicators (Italian + English)
    const followUpKeywords = [
      // Italian
      'dimmi di più', 'spiegami', 'approfondisci', 'riassumi', 'cosa dice',
      'quali sono', 'perché', 'come', 'quando', 'chi', 'dove',
      'secondo le fonti', 'dalle fonti', 'in base a', 'e poi',
      'altro su', 'maggiori dettagli', 'puoi spiegarmi',
      // English
      'tell me more', 'explain', 'summarize', 'what does it say',
      'according to', 'from the sources', 'based on',
      // Short questions (likely follow-ups)
      'e?', 'quindi?', 'cioè?', 'cosa?', 'perché?'
    ];

    // Check if message contains follow-up keywords
    if (followUpKeywords.some(kw => lowerMsg.includes(kw))) {
      return true;
    }

    // Short questions are likely follow-ups
    if (lowerMsg.length < 50 && lowerMsg.endsWith('?')) {
      return true;
    }

    // New search indicators (should NOT use existing context)
    const newSearchKeywords = [
      'cerca', 'ricerca', 'trova', 'search', 'find',
      'nuove notizie', 'ultime notizie', 'aggiornamenti',
      'nuovo argomento', 'parliamo di', 'cambiamo argomento'
    ];

    // If contains new search keywords, it's not a follow-up
    if (newSearchKeywords.some(kw => lowerMsg.includes(kw))) {
      return false;
    }

    // Default: if sources exist and question is somewhat short, treat as follow-up
    return lowerMsg.length < 100;
  }, [hasLoadedSources]);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Check health on mount
  useEffect(() => {
    checkHealth();
  }, []);

  // Listen for chat status updates (progress steps)
  useEffect(() => {
    const handleChatStatus = (status: { step: string; message: string; detail?: string }) => {
      console.log('[UI] Chat status:', status.step, status.message);
      setChatStatus(status);

      // Clear status when done
      if (status.step === 'done' || status.step === 'error') {
        setTimeout(() => setChatStatus(null), 1000);
      }
    };

    window.surBrowser.onChatStatus(handleChatStatus);

    return () => {
      window.surBrowser.removeListener('chat:status');
    };
  }, []);

  // Set up tab event listeners
  useEffect(() => {
    const handleTabUpdated = (tab: TabInfo) => {
      if (activeTab && tab.id === activeTab.id) {
        setActiveTab(tab);
        setBrowserUrl(tab.url);

        // Show capturing indicator when loading starts
        if (tab.isLoading) {
          setIsCapturing(true);
        }
      }
    };

    window.surBrowser.onTabUpdated(handleTabUpdated);
    window.surBrowser.onTabNavigation((tabId, url) => {
      if (activeTab && tabId === activeTab.id) {
        setBrowserUrl(url);
        // Reset live capture when navigating to new page
        setLiveCapture(null);
        setIsCapturing(true);
      }
    });

    return () => {
      window.surBrowser.removeListener('tab:updated');
      window.surBrowser.removeListener('tab:navigation');
    };
  }, [activeTab]);

  // Listen for automatic DOM capture events
  useEffect(() => {
    const handleDOMCaptured = (result: CapturedDOMResult) => {
      console.log('[UI] DOM captured:', result.url, result.success ? 'OK' : result.error);
      setIsCapturing(false);

      if (result.success && result.sur) {
        setLiveCapture(result);

        // Clear selected source when we have live capture
        // (live capture takes precedence)
        if (selectedSource && selectedSource.url !== result.url) {
          // Keep selected source if it matches the captured URL
        }
      }
    };

    window.surBrowser.onDOMCaptured(handleDOMCaptured);

    return () => {
      window.surBrowser.removeListener('dom:captured');
    };
  }, [selectedSource]);

  // Trigger manual capture when tab becomes active and page is already loaded
  useEffect(() => {
    if (activeTab && !activeTab.isLoading && activeTab.url && activeTab.url !== 'about:blank') {
      // Small delay to let the page settle
      const timer = setTimeout(async () => {
        console.log('[UI] Triggering manual capture for already-loaded page:', activeTab.url);
        setIsCapturing(true);
        try {
          await window.surBrowser.captureActiveDOM(8);
        } catch (err) {
          console.error('[UI] Manual capture failed:', err);
          setIsCapturing(false);
        }
      }, 500);

      return () => clearTimeout(timer);
    }
  }, [activeTab?.id, activeTab?.url]);

  // Debounce timer ref for bounds update
  const boundsUpdateTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastBoundsRef = useRef<string>('');

  // Update browser bounds when panel resizes (debounced)
  const updateBrowserBounds = useCallback(() => {
    if (!browserPanelRef.current || !activeTab) return;

    const rect = browserPanelRef.current.getBoundingClientRect();
    const newBounds = {
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };

    // Only update if bounds actually changed
    const boundsKey = JSON.stringify(newBounds);
    if (boundsKey === lastBoundsRef.current) return;

    // Debounce the IPC call
    if (boundsUpdateTimerRef.current) {
      clearTimeout(boundsUpdateTimerRef.current);
    }

    boundsUpdateTimerRef.current = setTimeout(() => {
      lastBoundsRef.current = boundsKey;
      window.surBrowser.setBrowserBounds(newBounds);
    }, 100);
  }, [activeTab]);

  // Update bounds on resize
  useEffect(() => {
    if (!activeTab) return;

    updateBrowserBounds();
    window.addEventListener('resize', updateBrowserBounds);

    return () => {
      window.removeEventListener('resize', updateBrowserBounds);
    };
  }, [activeTab, updateBrowserBounds]);

  const checkHealth = async () => {
    try {
      const health = await window.surBrowser.checkChatHealth();
      setIsOnline(health.online);
    } catch {
      setIsOnline(false);
    }
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const messageText = input.trim();
    const useExistingContext = isFollowUpQuestion(messageText);

    const userMessage: Message = {
      id: generateId(),
      role: 'user',
      content: messageText,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      // Automatically detect if this is a follow-up question
      const options = useExistingContext && sources.length > 0
        ? { useExistingContext: true, existingSources: sources }
        : undefined;

      console.log(`[Chat] Sending message, useExistingContext=${useExistingContext}, sources=${sources.length}`);

      const response = await window.surBrowser.sendMessage(messageText, conversationId, options);

      if (!response.success) {
        throw new Error(response.error || 'Request failed');
      }

      // Build list of used sources for this message
      let usedSourcesForMessage: UsedSource[] = [];

      if (useExistingContext) {
        // Follow-up: show existing sources used
        usedSourcesForMessage = sources.map(s => ({ url: s.url, title: s.title }));
      } else if (response.sources && response.sources.length > 0) {
        // New search: add sources and reference them
        setSources((prev) => [...prev, ...(response.sources as SURSource[])]);
        usedSourcesForMessage = (response.sources as SURSource[]).map(s => ({ url: s.url, title: s.title }));
      }

      const assistantMessage: Message = {
        id: generateId(),
        role: 'assistant',
        content: response.message || 'Ecco la mia risposta.',
        sourcesCount: usedSourcesForMessage.length,
        usedSources: usedSourcesForMessage.length > 0 ? usedSourcesForMessage : undefined,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMessage]);

      // Save to history (only for new searches, not follow-ups)
      if (!useExistingContext) {
        addToHistory(messageText, usedSourcesForMessage.length);
      }
    } catch (error) {
      console.error('Chat error:', error);
      const errorMessage: Message = {
        id: generateId(),
        role: 'assistant',
        content: error instanceof Error
          ? `Mi dispiace, si è verificato un errore: ${error.message}`
          : 'Mi dispiace, si è verificato un errore. Riprova più tardi.',
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Open URL in browser panel and select source for dual view
  const openInBrowser = async (url: string, source?: SURSource) => {
    try {
      // Set the selected source for dual view
      if (source) {
        setSelectedSource(source);
        // User clicked a cached source - prioritize showing cached SUR
        setShowCachedSource(true);
      } else {
        // Find source by URL if not provided
        const matchingSource = sources.find(s => s.url === url);
        if (matchingSource) {
          setSelectedSource(matchingSource);
          setShowCachedSource(true);
        } else {
          // Manual navigation - use live capture
          setShowCachedSource(false);
        }
      }

      if (!activeTab) {
        // Create new tab
        const tab = await window.surBrowser.createTab(url);
        setActiveTab(tab);
        setBrowserUrl(url);
        // Wait for the panel to render, then update bounds
        setTimeout(updateBrowserBounds, 100);
      } else {
        // Navigate existing tab
        await window.surBrowser.navigate(activeTab.id, url);
        setBrowserUrl(url);
      }
    } catch (error) {
      console.error('Failed to open URL:', error);
    }
  };

  // Browser navigation handlers
  const handleBrowserBack = () => {
    if (activeTab?.canGoBack) {
      window.surBrowser.goBack(activeTab.id);
    }
  };

  const handleBrowserForward = () => {
    if (activeTab?.canGoForward) {
      window.surBrowser.goForward(activeTab.id);
    }
  };

  const handleBrowserReload = () => {
    if (activeTab) {
      window.surBrowser.reload(activeTab.id);
    }
  };

  const handleBrowserNavigate = (e: React.FormEvent) => {
    e.preventDefault();
    if (browserUrl.trim()) {
      // Manual navigation via URL bar - reset cached source flag
      setShowCachedSource(false);
      setSelectedSource(null);
      openInBrowser(browserUrl.trim());
    }
  };

  const totalSaved = sources.reduce((acc, s) => acc + (s.originalBytes - s.surBytes), 0);
  // More conservative token estimate: ~6 chars per token for HTML (more verbose than plain text)
  const totalTokens = Math.round(totalSaved / 6);

  // Handler for "Nuova Ricerca" - clears sources and resets conversation
  const handleNewSearch = async () => {
    // Clear all sources and UI state
    setSources([]);
    setSelectedSource(null);
    setShowCachedSource(false);
    setLiveCapture(null);
    setMessages([
      {
        id: generateId(),
        role: 'assistant',
        content: t('chat.clearedSources'),
        timestamp: new Date(),
      },
    ]);

    // Navigate to about:blank to clear the Human View (BrowserView)
    if (activeTab) {
      try {
        await window.surBrowser.navigate(activeTab.id, 'about:blank');
      } catch (error) {
        console.error('[NewSearch] Error navigating to about:blank:', error);
      }
    }
  };

  return (
    <div className="sur-hybrid-layout">
      {/* API Key Setup Modal */}
      <ApiKeySetup
        isOpen={showApiKeySetup}
        onApiKeySet={handleApiKeySet}
        isRequired={!apiKeyConfigured}
        onClose={() => setShowApiKeySetup(false)}
      />

      {/* Graph Explorer Modal */}
      <SURGraphExplorer
        isOpen={showGraphExplorer}
        onClose={() => setShowGraphExplorer(false)}
        sources={sources}
      />

      {/* Header */}
      <header className="sur-hybrid-header">
        <h1>{t('app.title')}</h1>
        <div className="header-status">
          <button
            className="graph-open-btn"
            onClick={() => setShowGraphExplorer(true)}
            disabled={sources.length === 0}
            title={t('graph.openGraph')}
          >
            <GraphIcon />
            <span>{t('graph.openGraph')}</span>
          </button>
          <span className={`status-dot ${isOnline ? 'online' : 'offline'}`} />
          <span>FRUX {isOnline ? t('status.online') : t('status.offline')}</span>
          <LanguageSelector />
          <button
            className="theme-toggle-btn"
            onClick={toggleTheme}
            title={theme === 'dark' ? t('theme.light') : t('theme.dark')}
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>
      </header>

      {/* Main 3-panel layout */}
      <main className="sur-hybrid-main">
        {/* Left: Chat Panel */}
        <div className="hybrid-chat-panel">
          <div className="chat-messages">
            {messages.map((msg) => {
              // Calculate savings for this message's sources
              let msgTotalSaved = 0;
              let msgTotalOriginal = 0;
              if (msg.usedSources && msg.usedSources.length > 0) {
                // Find matching sources to get their bytes
                msg.usedSources.forEach(usedSource => {
                  const matchingSource = sources.find(s => s.url === usedSource.url);
                  if (matchingSource) {
                    msgTotalOriginal += matchingSource.originalBytes;
                    msgTotalSaved += matchingSource.originalBytes - matchingSource.surBytes;
                  }
                });
              }
              return (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  totalSaved={msgTotalSaved}
                  totalOriginal={msgTotalOriginal}
                />
              );
            })}
            {isLoading && <ThinkingIndicator status={chatStatus} />}
            <div ref={messagesEndRef} />
          </div>

          {/* History Panel */}
          {showHistory && searchHistory.length > 0 && (
            <div className="history-panel">
              <div className="history-header">
                <span><HistoryIcon /> {t('history.title')}</span>
                <div className="history-actions">
                  <button className="history-clear-btn" onClick={clearHistory} title={t('history.clear')}>
                    <TrashIcon />
                  </button>
                  <button className="history-close-btn" onClick={() => setShowHistory(false)}>
                    <CloseIcon />
                  </button>
                </div>
              </div>
              <div className="history-list">
                {searchHistory.map((item) => (
                  <button
                    key={item.id}
                    className="history-item"
                    onClick={() => repeatSearch(item.query)}
                  >
                    <span className="history-query">{item.query}</span>
                    <span className="history-meta">
                      {item.sourcesCount} {t('sources.sources')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="chat-input-container">
            <div className="chat-input-wrapper">
              {searchHistory.length > 0 && (
                <button
                  className={`chat-history-btn ${showHistory ? 'active' : ''}`}
                  onClick={() => setShowHistory(!showHistory)}
                  title={t('history.title')}
                >
                  <HistoryIcon />
                </button>
              )}
              <textarea
                className="chat-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t('chat.placeholder')}
                rows={1}
                disabled={isLoading}
              />
              {speechSupported && (
                <button
                  className={`chat-voice-btn ${isListening ? 'listening' : ''}`}
                  onClick={toggleVoiceInput}
                  disabled={isLoading}
                  title={isListening ? t('voice.stop') : t('voice.start')}
                >
                  {isListening ? <MicrophoneOffIcon /> : <MicrophoneIcon />}
                </button>
              )}
              <button
                className="chat-send-btn"
                onClick={handleSend}
                disabled={!input.trim() || isLoading}
                title={t('chat.sendMessage')}
              >
                <SendIcon />
              </button>
            </div>
          </div>
        </div>

        {/* Center: Dual View Panel (Agent View + Human View) */}
        <div className="hybrid-browser-panel">
          {/* Browser toolbar */}
          <div className="browser-toolbar">
            <div className="browser-nav-group">
              <button
                className="browser-nav-btn"
                onClick={handleBrowserBack}
                disabled={!activeTab?.canGoBack}
                title="Indietro"
              >
                <BackIcon />
              </button>
              <button
                className="browser-nav-btn"
                onClick={handleBrowserForward}
                disabled={!activeTab?.canGoForward}
                title="Avanti"
              >
                <ForwardIcon />
              </button>
              <button
                className="browser-nav-btn"
                onClick={handleBrowserReload}
                disabled={!activeTab}
                title="Ricarica"
              >
                <RefreshIcon />
              </button>
            </div>
            <form className="browser-url-form" onSubmit={handleBrowserNavigate}>
              <input
                type="text"
                className="browser-url-input"
                value={browserUrl}
                onChange={(e) => setBrowserUrl(e.target.value)}
                placeholder={t('browser.urlPlaceholder')}
              />
            </form>
            {/* Dual View toggle */}
            <div className="dual-view-toggle">
              <button
                className={`view-toggle-btn ${showDualView ? 'active' : ''}`}
                onClick={() => setShowDualView(!showDualView)}
                title={showDualView ? 'Mostra solo Human View' : 'Mostra Dual View'}
              >
                <SplitIcon />
                <span>Dual</span>
              </button>
            </div>
          </div>

          {/* Dual View Content Area */}
          <div className={`browser-content-wrapper ${showDualView ? 'dual' : 'single'}`}>
            {/* Agent View - What AI sees (SUR content) */}
            {showDualView && (
              <div className="agent-view-panel">
                <div className="view-header">
                  <RobotIcon />
                  <span>{t('agentView.title')}</span>
                  <span className="view-subtitle">
                    {isCapturing ? t('agentView.capturing') : showCachedSource && selectedSource ? t('agentView.cachedSur') : t('agentView.subtitle')}
                  </span>
                  {showCachedSource && selectedSource ? (
                    <span className="cached-badge">CACHED</span>
                  ) : liveCapture && !showCachedSource ? (
                    <span className="live-badge">LIVE</span>
                  ) : null}
                </div>
                <div className="agent-view-content">
                  {/* Priority: 1. Cached source (if clicked), 2. Live capture, 3. Empty state */}
                  {showCachedSource && selectedSource ? (
                    // User clicked a source - show cached SUR immediately (no re-capture)
                    <AgentViewContent source={selectedSource} />
                  ) : isCapturing ? (
                    <div className="view-loading-state">
                      <div className="capture-spinner" />
                      <p>{t('agentView.capturingDom')}</p>
                      <span>{t('agentView.waitingJs')}</span>
                    </div>
                  ) : liveCapture?.success && liveCapture.sur ? (
                    <LiveCaptureContent capture={liveCapture} />
                  ) : selectedSource ? (
                    <AgentViewContent source={selectedSource} />
                  ) : (
                    <div className="view-empty-state">
                      <RobotIcon />
                      <p>{t('agentView.emptyTitle')}</p>
                      <span>{t('agentView.emptySubtitle')}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Human View - What humans see (website) */}
            <div className="human-view-panel">
              <div className="view-header">
                <EyeIcon />
                <span>{t('humanView.title')}</span>
                <span className="view-subtitle">{t('humanView.subtitle')}</span>
              </div>
              {/* Social Media Quick Access Bar */}
              <div className="social-quick-access">
                <span className="social-label">{t('social.quickAccess')}</span>
                <div className="social-icons">
                  {SOCIAL_LINKS.map((social) => (
                    <button
                      key={social.name}
                      className="social-icon-btn"
                      onClick={async () => {
                        try {
                          if (!activeTab) {
                            // Create new tab if none exists
                            const tab = await window.surBrowser.createTab(social.url);
                            setActiveTab(tab);
                            setBrowserUrl(social.url);
                            setTimeout(updateBrowserBounds, 100);
                          } else {
                            // Navigate existing tab
                            await window.surBrowser.navigate(activeTab.id, social.url);
                            setBrowserUrl(social.url);
                          }
                        } catch (error) {
                          console.error('[Social] Navigation error:', error);
                        }
                      }}
                      title={social.name}
                      style={{ '--social-color': social.color } as React.CSSProperties}
                    >
                      <social.icon />
                    </button>
                  ))}
                </div>
              </div>
              <div className="browser-content" ref={browserPanelRef}>
                {!activeTab && (
                  <div className="view-empty-state">
                    <EyeIcon />
                    <p>{t('humanView.emptyTitle')}</p>
                    <span>{t('humanView.emptySubtitle')}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: SUR Sources Panel */}
        <div className="hybrid-sources-panel">
          <div className="sources-header">
            <div className="sources-header-top">
              <h2>{t('sources.title')}</h2>
              {sources.length > 0 && (
                <button
                  className="new-search-btn"
                  onClick={handleNewSearch}
                  title={t('sources.newSearchTitle')}
                >
                  <NewSearchIcon />
                  <span>{t('sources.newSearch')}</span>
                </button>
              )}
            </div>
            {sources.length > 0 && (
              <span className="sources-stats">
                {sources.length} {t('sources.sources')} • {formatBytes(totalSaved)} {t('sources.saved')}
              </span>
            )}
          </div>

          <div className="sources-list">
            {sources.length === 0 ? (
              <div className="sources-empty-state">
                <div className="sources-empty-icon"><UsingContextIcon /></div>
                <p>{t('sources.emptyTitle')}</p>
                <span>{t('sources.emptySubtitle')}</span>
              </div>
            ) : (
              sources.map((source) => (
                <SURSourceCard
                  key={source.id || source.url}
                  source={source}
                  isSelected={selectedSource?.url === source.url}
                  onOpen={() => openInBrowser(source.url, source)}
                />
              ))
            )}
          </div>
        </div>
      </main>

      {/* Status Bar */}
      <footer className="sur-hybrid-footer">
        <div className="status-stats">
          <span className="status-stat-item"><PagesIcon /> {sources.length} {t('stats.pages')}</span>
          <span className="status-stat-item"><TokensSavedIcon /> ~{totalTokens.toLocaleString()} {t('stats.tokens')}</span>
          <span className="status-stat-item"><SavingsIcon /> ${(totalTokens * 0.000008).toFixed(4)} {t('stats.saved')}</span>
        </div>
        {activeTab && (
          <div className="browser-status">
            {activeTab.isLoading ? (
              <><ProcessingIcon /> {t('status.loading')}</>
            ) : (
              <><PagesIcon /> {activeTab.title || t('browser.newTab')}</>
            )}
          </div>
        )}
      </footer>
    </div>
  );
}

// ============================================
// MESSAGE BUBBLE
// ============================================

// Simple markdown parser for bold, italic, and line breaks
function parseMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  let key = 0;

  // Split by newlines first, then process each line
  const lines = text.split('\n');

  lines.forEach((line, lineIndex) => {
    if (lineIndex > 0) {
      parts.push(<br key={`br-${key++}`} />);
    }

    // Process bold (**text**) and italic (*text*)
    const regex = /(\*\*(.+?)\*\*|\*(.+?)\*)/g;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(line)) !== null) {
      // Add text before match
      if (match.index > lastIndex) {
        parts.push(line.slice(lastIndex, match.index));
      }

      if (match[2]) {
        // Bold
        parts.push(<strong key={`b-${key++}`}>{match[2]}</strong>);
      } else if (match[3]) {
        // Italic
        parts.push(<em key={`i-${key++}`}>{match[3]}</em>);
      }

      lastIndex = regex.lastIndex;
    }

    // Add remaining text
    if (lastIndex < line.length) {
      parts.push(line.slice(lastIndex));
    }
  });

  return parts;
}

interface MessageBubbleProps {
  message: Message;
  totalSaved?: number;  // bytes saved for this message's sources
  totalOriginal?: number;  // original bytes
}

function MessageBubble({ message, totalSaved, totalOriginal }: MessageBubbleProps) {
  // Calculate compression stats if we have source info
  const compressionRatio = totalOriginal && totalOriginal > 0
    ? Math.round(((totalSaved || 0) / totalOriginal) * 100)
    : 0;
  // More conservative: ~6 chars per token for HTML
  const tokensEstimate = Math.round((totalSaved || 0) / 6);

  return (
    <div className={`message ${message.role}`}>
      <div className="message-avatar">
        {message.role === 'user' ? 'U' : 'S'}
      </div>
      <div className="message-content">
        <div className="message-text">{parseMarkdown(message.content)}</div>
        {/* Fonti usate section - shows clickable source links */}
        {message.usedSources && message.usedSources.length > 0 && (
          <div className="message-used-sources">
            <div className="used-sources-header">
              <span className="used-sources-icon"><UsingContextIcon /></span>
              <span className="used-sources-title">Fonti ({message.usedSources.length})</span>
            </div>
            <ul className="used-sources-list">
              {message.usedSources.map((source, idx) => (
                <li key={idx} className="used-source-item">
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="used-source-link"
                    title={source.url}
                  >
                    <span className="used-source-favicon"><SourceLinkIcon /></span>
                    <span className="used-source-title">{source.title || new URL(source.url).hostname}</span>
                    <ExternalLinkIcon />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* Token Savings Card - shows global savings for this response */}
        {message.role === 'assistant' && totalSaved !== undefined && totalSaved > 0 && (
          <div className="message-savings-card">
            <div className="savings-card-header">
              <TokensSavedIcon />
              <span>Risparmio SUR</span>
            </div>
            <div className="savings-card-stats">
              <div className="savings-stat">
                <span className="savings-stat-value">~{tokensEstimate.toLocaleString()}</span>
                <span className="savings-stat-label">tokens</span>
              </div>
              <div className="savings-stat">
                <span className="savings-stat-value">{formatBytes(totalSaved)}</span>
                <span className="savings-stat-label">risparmiati</span>
              </div>
              <div className="savings-stat">
                <span className="savings-stat-value highlight">-{compressionRatio}%</span>
                <span className="savings-stat-label">compressione</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================
// THINKING INDICATOR WITH STATUS STEPS
// ============================================

interface ChatStatusInfo {
  step: string;
  message: string;
  detail?: string;
}

// Map status steps to React icon components
const STATUS_ICON_COMPONENTS: Record<string, () => JSX.Element> = {
  searching: SearchingIcon,
  converting: ConvertingIcon,
  analyzing: AnalyzingIcon,
  generating: GeneratingIcon,
  'using-context': UsingContextIcon,
  'direct-capture': DirectCaptureIcon,
  'deep-dive': DeepDiveIcon,
  done: DoneIcon,
  error: ErrorStatusIcon,
};

// Map status step keys to i18n translation keys
const STATUS_I18N_KEYS: Record<string, string> = {
  searching: 'status.searching',
  converting: 'status.converting',
  analyzing: 'status.analyzing',
  generating: 'status.generating',
  'using-context': 'status.usingContext',
  'direct-capture': 'status.directCapture',
  'deep-dive': 'status.deepDive',
  done: 'status.done',
  error: 'status.error',
};

function ThinkingIndicator({ status }: { status: ChatStatusInfo | null }) {
  const { t } = useTranslation();
  const IconComponent = status ? STATUS_ICON_COMPONENTS[status.step] || ProcessingIcon : ProcessingIcon;
  const i18nKey = status ? STATUS_I18N_KEYS[status.step] : null;
  const label = i18nKey ? t(i18nKey) : t('status.processing');
  const message = status?.message || t('status.loading');

  return (
    <div className="thinking-indicator">
      <div className="thinking-status">
        <span className="thinking-icon"><IconComponent /></span>
        <div className="thinking-content">
          <span className="thinking-label">{label}</span>
          <span className="thinking-message">{message}</span>
          {status?.detail && (
            <span className="thinking-detail">{status.detail}</span>
          )}
        </div>
      </div>
      <div className="thinking-dots">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

// ============================================
// TREE VIEW ICONS
// ============================================

const TreeChevronIcon = ({ expanded }: { expanded: boolean }) => (
  <svg
    className={`tree-chevron ${expanded ? 'expanded' : ''}`}
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <path d="m9 18 6-6-6-6" />
  </svg>
);

const TreeObjectIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
  </svg>
);

const TreeArrayIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="8" y1="6" x2="21" y2="6" />
    <line x1="8" y1="12" x2="21" y2="12" />
    <line x1="8" y1="18" x2="21" y2="18" />
    <line x1="3" y1="6" x2="3.01" y2="6" />
    <line x1="3" y1="12" x2="3.01" y2="12" />
    <line x1="3" y1="18" x2="3.01" y2="18" />
  </svg>
);

const TreeStringIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="4 7 4 4 20 4 20 7" />
    <line x1="9" y1="20" x2="15" y2="20" />
    <line x1="12" y1="4" x2="12" y2="20" />
  </svg>
);

const TreeLinkIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </svg>
);

const TreeNumberIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="4" y1="9" x2="20" y2="9" />
    <line x1="4" y1="15" x2="20" y2="15" />
    <line x1="10" y1="3" x2="8" y2="21" />
    <line x1="16" y1="3" x2="14" y2="21" />
  </svg>
);

// ============================================
// HYBRID TREE VIEW COMPONENT
// ============================================

interface TreeNodeProps {
  keyName: string;
  value: unknown;
  depth: number;
  defaultExpanded?: boolean;
}

function TreeNode({ keyName, value, depth, defaultExpanded = false }: TreeNodeProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  // Detect value type
  const isArray = Array.isArray(value);
  const isObject = value !== null && typeof value === 'object' && !isArray;
  const isLink = typeof value === 'string' && (value.startsWith('http://') || value.startsWith('https://'));
  const isString = typeof value === 'string';
  const isNumber = typeof value === 'number';
  const isBoolean = typeof value === 'boolean';
  const isNull = value === null;
  const isEmpty = (isArray && (value as unknown[]).length === 0) ||
                  (isObject && Object.keys(value as object).length === 0);

  // Check if this is a links array (special formatting)
  const isLinksArray = isArray && keyName.toLowerCase().includes('link') &&
    (value as unknown[]).length > 0 &&
    typeof (value as unknown[])[0] === 'object' &&
    ((value as unknown[])[0] as { href?: string })?.href;

  // Check if this is a simple string array (keywords, etc.)
  const isSimpleStringArray = isArray &&
    (value as unknown[]).length > 0 &&
    (value as unknown[]).every(v => typeof v === 'string');

  // Format key name for display
  const formatKeyName = (key: string): string => {
    return key
      .replace(/([A-Z])/g, ' $1')
      .replace(/[_-]/g, ' ')
      .replace(/^\w/, c => c.toUpperCase())
      .trim();
  };

  // Render leaf value (primitive types)
  const renderLeafValue = () => {
    if (isNull) {
      return <span className="tree-value null">null</span>;
    }
    if (isBoolean) {
      return <span className={`tree-value boolean ${value ? 'true' : 'false'}`}>{String(value)}</span>;
    }
    if (isNumber) {
      return <span className="tree-value number">{value as number}</span>;
    }
    if (isLink) {
      return (
        <a href={value as string} target="_blank" rel="noopener noreferrer" className="tree-value link">
          {(value as string).length > 50 ? (value as string).substring(0, 50) + '...' : value as string}
        </a>
      );
    }
    if (isString) {
      const strValue = value as string;
      // Truncate long strings
      const displayValue = strValue.length > 200 ? strValue.substring(0, 200) + '...' : strValue;
      return <span className="tree-value string">{displayValue}</span>;
    }
    return null;
  };

  // Render simple string array (keywords, tags)
  const renderSimpleStringArray = () => (
    <div className="tree-simple-array">
      {(value as string[]).map((item, idx) => (
        <span key={idx} className="tree-array-tag">{item}</span>
      ))}
    </div>
  );

  // Render links array (special formatting)
  const renderLinksArray = () => (
    <ul className="tree-links-list">
      {(value as Array<{ text?: string; href?: string }>).slice(0, 15).map((link, idx) => (
        <li key={idx} className="tree-link-item">
          <TreeLinkIcon />
          <a href={link.href} target="_blank" rel="noopener noreferrer" className="tree-link">
            {link.text || link.href}
          </a>
        </li>
      ))}
      {(value as unknown[]).length > 15 && (
        <li className="tree-more-items">...e altri {(value as unknown[]).length - 15} link</li>
      )}
    </ul>
  );

  // Render expandable object/array
  const renderExpandable = () => {
    const entries = isArray
      ? (value as unknown[]).map((v, i) => [`[${i}]`, v] as [string, unknown])
      : Object.entries(value as object);

    const itemCount = entries.length;
    const TypeIcon = isArray ? TreeArrayIcon : TreeObjectIcon;

    return (
      <div className="tree-node expandable">
        <div
          className={`tree-node-header ${expanded ? 'expanded' : ''}`}
          onClick={() => setExpanded(!expanded)}
        >
          <TreeChevronIcon expanded={expanded} />
          <TypeIcon />
          <span className="tree-key">{formatKeyName(keyName)}</span>
          <span className="tree-count">{itemCount} {isArray ? 'items' : 'keys'}</span>
        </div>
        {expanded && (
          <div className="tree-node-children">
            {entries.map(([k, v]) => (
              <TreeNode key={k} keyName={k} value={v} depth={depth + 1} />
            ))}
          </div>
        )}
      </div>
    );
  };

  // Empty arrays/objects
  if (isEmpty) {
    return (
      <div className="tree-node leaf">
        <div className="tree-node-header">
          {isArray ? <TreeArrayIcon /> : <TreeObjectIcon />}
          <span className="tree-key">{formatKeyName(keyName)}</span>
          <span className="tree-value empty">(vuoto)</span>
        </div>
      </div>
    );
  }

  // Special rendering for links arrays
  if (isLinksArray) {
    return (
      <div className="tree-node expandable">
        <div
          className={`tree-node-header ${expanded ? 'expanded' : ''}`}
          onClick={() => setExpanded(!expanded)}
        >
          <TreeChevronIcon expanded={expanded} />
          <TreeArrayIcon />
          <span className="tree-key">{formatKeyName(keyName)}</span>
          <span className="tree-count">{(value as unknown[]).length} link</span>
        </div>
        {expanded && (
          <div className="tree-node-children">
            {renderLinksArray()}
          </div>
        )}
      </div>
    );
  }

  // Special rendering for simple string arrays (inline tags)
  if (isSimpleStringArray) {
    return (
      <div className="tree-node expandable">
        <div
          className={`tree-node-header ${expanded ? 'expanded' : ''}`}
          onClick={() => setExpanded(!expanded)}
        >
          <TreeChevronIcon expanded={expanded} />
          <TreeArrayIcon />
          <span className="tree-key">{formatKeyName(keyName)}</span>
          <span className="tree-count">{(value as unknown[]).length} items</span>
        </div>
        {expanded && (
          <div className="tree-node-children">
            {renderSimpleStringArray()}
          </div>
        )}
      </div>
    );
  }

  // Objects and arrays
  if (isObject || isArray) {
    return renderExpandable();
  }

  // Leaf nodes (primitives)
  return (
    <div className="tree-node leaf">
      <div className="tree-node-header">
        {isLink ? <TreeLinkIcon /> : isNumber ? <TreeNumberIcon /> : <TreeStringIcon />}
        <span className="tree-key">{formatKeyName(keyName)}</span>
        {renderLeafValue()}
      </div>
    </div>
  );
}

// ============================================
// AGENT VIEW CONTENT - Displays SUR content with Hybrid Tree
// ============================================

function AgentViewContent({ source }: { source: SURSource }) {
  const sur = source.sur as SURContent;
  const compressionRatio = source.originalBytes > 0
    ? Math.round(((source.originalBytes - source.surBytes) / source.originalBytes) * 100)
    : 0;

  // Build a clean tree structure from SUR
  const buildTreeData = useMemo(() => {
    if (!source.sur) return {};

    // Clone and clean the SUR data for display
    const surData = source.sur as Record<string, unknown>;
    const treeData: Record<string, unknown> = {};

    // Priority order for keys (most important first)
    const priorityKeys = ['title', 'meta', 'summary', 'content', 'links', 'images', 'tables', 'code'];
    const processedKeys = new Set<string>();

    // Add priority keys first
    priorityKeys.forEach(key => {
      if (surData[key] !== undefined && surData[key] !== null) {
        treeData[key] = surData[key];
        processedKeys.add(key);
      }
    });

    // Add remaining keys
    Object.keys(surData).forEach(key => {
      if (!processedKeys.has(key) && surData[key] !== undefined && surData[key] !== null) {
        treeData[key] = surData[key];
      }
    });

    return treeData;
  }, [source.sur]);

  return (
    <div className="agent-content">
      {/* Header with title and stats */}
      <div className="agent-header">
        {sur?.title && <h2 className="agent-title">{sur.title}</h2>}

        {/* Compression stats */}
        <div className="agent-stats">
          <div className="stat">
            <span className="stat-label">Originale</span>
            <span className="stat-value">{formatBytes(source.originalBytes)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">SUR</span>
            <span className="stat-value highlight">{formatBytes(source.surBytes)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Compresso</span>
            <span className="stat-value savings">-{compressionRatio}%</span>
          </div>
        </div>
      </div>

      {/* EXTRACTED HEADLINES - What was actually sent to AI */}
      {source.extractedHeadlines && source.extractedHeadlines.length > 0 && (
        <div className="agent-section headlines-section">
          <h3>Titoli Estratti ({source.extractedHeadlines.length})</h3>
          <p className="section-note">Questi sono i titoli inviati all'AI</p>
          <ul className="headlines-list">
            {source.extractedHeadlines.map((headline, idx) => (
              <li key={idx} className="headline-item">
                <span className="headline-number">{idx + 1}.</span>
                <span className="headline-text">{headline.text}</span>
                {headline.url && (
                  <a
                    href={headline.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="headline-link"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Leggi
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Hybrid Tree Explorer */}
      <div className="agent-tree-explorer">
        <div className="tree-header">
          <TreeObjectIcon />
          <span>SUR Structure</span>
        </div>
        <div className="tree-content">
          {Object.entries(buildTreeData).map(([key, value]) => (
            <TreeNode
              key={key}
              keyName={key}
              value={value}
              depth={0}
              defaultExpanded={false}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================
// LIVE CAPTURE CONTENT - Displays live DOM capture with Tree
// ============================================

function LiveCaptureContent({ capture }: { capture: CapturedDOMResult }) {
  if (!capture.sur) return null;

  const sur = capture.sur.sur as SURContent;
  const metrics = capture.sur.metrics;
  const compressionRatio = metrics.originalBytes > 0
    ? Math.round(((metrics.originalBytes - metrics.surBytes) / metrics.originalBytes) * 100)
    : 0;

  // Build tree data from live capture
  const buildTreeData = useMemo(() => {
    if (!capture.sur?.sur) return {};

    const surData = capture.sur.sur as Record<string, unknown>;
    const treeData: Record<string, unknown> = {};

    const priorityKeys = ['title', 'meta', 'summary', 'content', 'links', 'images', 'tables', 'code'];
    const processedKeys = new Set<string>();

    priorityKeys.forEach(key => {
      if (surData[key] !== undefined && surData[key] !== null) {
        treeData[key] = surData[key];
        processedKeys.add(key);
      }
    });

    Object.keys(surData).forEach(key => {
      if (!processedKeys.has(key) && surData[key] !== undefined && surData[key] !== null) {
        treeData[key] = surData[key];
      }
    });

    return treeData;
  }, [capture.sur?.sur]);

  return (
    <div className="agent-content live-content">
      {/* Header with live badge and stats */}
      <div className="agent-header">
        {/* Live capture badge */}
        <div className="live-capture-badge">
          <span className="live-dot" />
          <span>DOM Renderizzato</span>
          <span className="capture-time">{capture.captureTime}ms</span>
        </div>

        {/* Title */}
        {(sur?.title || capture.title) && (
          <h2 className="agent-title">{sur?.title || capture.title}</h2>
        )}
        <p className="capture-url">{capture.url}</p>

        {/* Compression stats */}
        <div className="agent-stats">
          <div className="stat">
            <span className="stat-label">DOM HTML</span>
            <span className="stat-value">{formatBytes(metrics.originalBytes)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">SUR</span>
            <span className="stat-value highlight">{formatBytes(metrics.surBytes)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Compresso</span>
            <span className="stat-value savings">-{compressionRatio}%</span>
          </div>
        </div>
      </div>

      {/* Hybrid Tree Explorer */}
      {/* Hybrid Tree Explorer */}
      <div className="agent-tree-explorer">
        <div className="tree-header">
          <TreeObjectIcon />
          <span>Live SUR Structure</span>
        </div>
        <div className="tree-content">
          {Object.entries(buildTreeData).map(([key, value]) => (
            <TreeNode
              key={key}
              keyName={key}
              value={value}
              depth={0}
              defaultExpanded={false}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================
// SUR SOURCE CARD
// ============================================

interface SURSourceCardProps {
  source: SURSource;
  isSelected?: boolean;
  onOpen: () => void;
}

function SURSourceCard({ source, isSelected, onOpen }: SURSourceCardProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const compressionRatio = source.originalBytes > 0
    ? Math.round(((source.originalBytes - source.surBytes) / source.originalBytes) * 100)
    : 0;

  // Extract summary from SUR if available (handling SUR v2.0 structure)
  // CSS line-clamp handles truncation elegantly, no manual slicing needed
  const summary = useMemo(() => {
    const sur = source.sur as SURContent;
    if (!sur) return null;

    // 1. Try meta description first (most reliable, always present)
    if (sur.meta?.description) {
      return sur.meta.description;
    }

    // 2. Try first unit summary from summary dict (L4)
    if (sur.summary && typeof sur.summary === 'object') {
      const summaryValues = Object.values(sur.summary);
      const firstSummary = summaryValues[0];
      if (firstSummary?.summary) {
        return firstSummary.summary;
      }
    }

    // 3. Try first unit content text from content dict (L5)
    if (sur.content && typeof sur.content === 'object') {
      const contentValues = Object.values(sur.content);
      const firstContent = contentValues[0];
      if (firstContent?.text) {
        return firstContent.text;
      }
    }

    return null;
  }, [source.sur]);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(JSON.stringify(source.sur, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = (e: React.MouseEvent) => {
    e.stopPropagation();
    // Generate a shareable data URL with the source info
    const shareData = {
      title: source.title,
      url: source.url,
      summary: summary,
      surBytes: source.surBytes,
      originalBytes: source.originalBytes,
    };
    const shareUrl = `${source.url}#sur=${btoa(encodeURIComponent(JSON.stringify(shareData)))}`;
    navigator.clipboard.writeText(shareUrl);
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2000);
  };

  const handleOpenClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onOpen();
  };

  return (
    <div className={`sur-source-card ${isSelected ? 'selected' : ''}`}>
      <div className="sur-source-header" onClick={() => setExpanded(!expanded)}>
        <div className="sur-source-info">
          <h3 className="sur-source-title">{source.title}</h3>
          <span className="sur-source-url">{new URL(source.url).hostname}</span>
          {/* Inline summary - single line, very discrete */}
          {summary && <p className="sur-source-summary">{summary}</p>}
        </div>
        <div className="sur-source-metrics">
          <span className="sur-source-size">
            {formatBytes(source.surBytes)}
          </span>
          {compressionRatio > 0 && (
            <span className="sur-source-savings">-{compressionRatio}%</span>
          )}
        </div>
        <ChevronIcon expanded={expanded} />
      </div>

      {/* Quick actions always visible */}
      <div className="sur-source-actions">
        <button className="sur-action-btn primary" onClick={handleOpenClick} title={t('sources.open')}>
          <ExternalLinkIcon /> {t('sources.open')}
        </button>
        <button className="sur-action-btn" onClick={handleCopy} title={t('sources.copy')}>
          <CopyIcon /> {copied ? t('sources.copied') : t('sources.copy')}
        </button>
        <button className="sur-action-btn" onClick={handleShare} title={t('share.title')}>
          <ShareIcon /> {shareCopied ? t('share.copied') : t('share.title')}
        </button>
      </div>

      {expanded && (
        <div className="sur-source-details">
          {/* Full summary when expanded */}
          {summary && (
            <div className="sur-source-full-summary">
              <p>{summary}</p>
            </div>
          )}
          <div className="sur-source-url-full">{source.url}</div>
          <pre className="sur-source-json">
            {JSON.stringify(source.sur, null, 2).slice(0, 500)}
            {JSON.stringify(source.sur, null, 2).length > 500 && '...'}
          </pre>
        </div>
      )}
    </div>
  );
}

export default SURAssistantUI;
