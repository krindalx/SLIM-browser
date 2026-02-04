/**
 * SUR Graph Explorer - Interactive 3D/2D visualization of SUR data
 *
 * Three visualization layers:
 * 1. Sources - Web pages and their shared links
 * 2. Structure - SUR document hierarchy
 * 3. Entities - Named entities extracted via NER
 */

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import ForceGraph2D from 'react-force-graph-2d';
import ForceGraph3D from 'react-force-graph-3d';

// ============================================
// TYPES
// ============================================

interface SURSource {
  id: string;
  url: string;
  title: string;
  originalBytes: number;
  surBytes: number;
  sur: unknown;
  fetchedAt: Date;
  usageCount: number;
}

interface GraphNode {
  id: string;
  name: string;
  type: 'source' | 'structure' | 'entity';
  layer: 'sources' | 'structure' | 'entities';
  color: string;
  size: number;
  data?: unknown;
  // For structure nodes
  structureType?: string;
  // For entity nodes
  entityType?: string;
  mentions?: number;
}

interface GraphLink {
  source: string;
  target: string;
  type: 'shared-link' | 'hierarchy' | 'co-occurrence';
  layer: 'sources' | 'structure' | 'entities';
  color: string;
  width: number;
  label?: string;
}

interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

interface ExtractedEntity {
  text: string;
  type: 'person' | 'organization' | 'location' | 'date' | 'url' | 'email' | 'hashtag' | 'mention';
  sourceId: string;
  count: number;
}

interface SURGraphExplorerProps {
  isOpen: boolean;
  onClose: () => void;
  sources: SURSource[];
  onEntityExtraction?: (entities: ExtractedEntity[]) => void;
}

// ============================================
// LAYER COLORS
// ============================================

const LAYER_COLORS = {
  sources: {
    node: '#3b82f6', // Blue
    link: 'rgba(59, 130, 246, 0.4)',
  },
  structure: {
    node: '#22c55e', // Green
    link: 'rgba(34, 197, 94, 0.4)',
  },
  entities: {
    node: '#a855f7', // Purple
    link: 'rgba(168, 85, 247, 0.4)',
  },
};

const ENTITY_TYPE_COLORS: Record<string, string> = {
  person: '#f97316',      // Orange
  organization: '#06b6d4', // Cyan
  location: '#84cc16',    // Lime
  date: '#f59e0b',        // Amber
  url: '#3b82f6',         // Blue
  email: '#ec4899',       // Pink
  hashtag: '#8b5cf6',     // Violet
  mention: '#14b8a6',     // Teal
};

const STRUCTURE_TYPE_COLORS: Record<string, string> = {
  root: '#22c55e',
  title: '#10b981',
  meta: '#6ee7b7',
  summary: '#34d399',
  content: '#4ade80',
  links: '#86efac',
  section: '#a7f3d0',
};

// ============================================
// NER EXTRACTION (Client-side + FRUX API)
// ============================================

// Regex patterns for client-side entity extraction
const ENTITY_PATTERNS = {
  // URLs
  url: /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi,
  // Email addresses
  email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi,
  // Hashtags
  hashtag: /#[a-zA-Z0-9_]+/gi,
  // Mentions (@username)
  mention: /@[a-zA-Z0-9_]+/gi,
  // Dates (various formats - EN and IT)
  date: /\b(\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{4}[-/]\d{1,2}[-/]\d{1,2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Gennaio|Febbraio|Marzo|Aprile|Maggio|Giugno|Luglio|Agosto|Settembre|Ottobre|Novembre|Dicembre)[a-z]* \d{1,2},? \d{4}|\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Gennaio|Febbraio|Marzo|Aprile|Maggio|Giugno|Luglio|Agosto|Settembre|Ottobre|Novembre|Dicembre)[a-z]* \d{4})\b/gi,
  // Capitalized words (potential names/organizations) - 2+ consecutive OR single with common name patterns
  properNoun: /\b([A-Z][a-zàèéìòù]+(?:\s+[A-Z][a-zàèéìòù]+)+)\b/g,
  // Single capitalized words that look like names (min 4 chars, not common words)
  singleName: /\b([A-Z][a-zàèéìòù]{3,})\b/g,
};

// Common words to exclude from entity extraction (EN + IT)
const COMMON_WORDS = new Set([
  // English
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'have', 'will', 'been', 'more', 'when',
  'what', 'which', 'their', 'about', 'into', 'just', 'over', 'such', 'also', 'back', 'after',
  'first', 'most', 'other', 'than', 'then', 'these', 'some', 'her', 'him', 'would', 'make',
  'like', 'time', 'very', 'can', 'said', 'each', 'tell', 'does', 'set', 'three', 'want',
  'well', 'way', 'look', 'only', 'come', 'could', 'good', 'give', 'use', 'take', 'find',
  'News', 'Home', 'View', 'Read', 'More', 'Click', 'Here', 'Next', 'Back', 'Page', 'Menu',
  'Search', 'Share', 'Copy', 'Save', 'Edit', 'Delete', 'Close', 'Open', 'Show', 'Hide',
  // Italian
  'questo', 'quella', 'quello', 'questi', 'queste', 'sono', 'essere', 'hanno', 'stato', 'stati',
  'della', 'delle', 'degli', 'dello', 'nella', 'nelle', 'negli', 'nello', 'sulla', 'sulle',
  'come', 'quando', 'dove', 'perché', 'cosa', 'quale', 'quali', 'tutto', 'tutti', 'tutte',
  'anche', 'ancora', 'sempre', 'prima', 'dopo', 'molto', 'poco', 'tanto', 'ogni', 'altro',
  'altri', 'altre', 'stesso', 'stessa', 'proprio', 'propria', 'solo', 'sola', 'grande', 'piccolo',
  'nuovo', 'nuova', 'buono', 'buona', 'ultimo', 'ultima', 'primo', 'prima', 'secondo', 'terzo',
  'Leggi', 'Vedi', 'Clicca', 'Scopri', 'Guarda', 'Cerca', 'Condividi', 'Salva', 'Apri', 'Chiudi',
  'Home', 'Menu', 'Foto', 'Video', 'Altro', 'Tutti', 'Tutte', 'Italia', 'Mondo', 'Sport',
  // Common web/article words
  'Article', 'Comment', 'Comments', 'Reply', 'Post', 'Posts', 'Blog', 'Author', 'Date', 'Time',
  'Category', 'Tags', 'Related', 'Popular', 'Featured', 'Latest', 'Breaking', 'Update', 'Updated',
]);

function extractEntitiesFromText(text: string, sourceId: string): ExtractedEntity[] {
  const entities: ExtractedEntity[] = [];
  const seen = new Set<string>();

  // Extract each entity type
  Object.entries(ENTITY_PATTERNS).forEach(([type, pattern]) => {
    const matches = text.match(pattern) || [];
    matches.forEach((match) => {
      const normalized = match.trim();
      const key = `${type}:${normalized.toLowerCase()}`;

      // Skip common words for single names
      if (type === 'singleName' && COMMON_WORDS.has(normalized)) {
        return;
      }

      if (!seen.has(key) && normalized.length > 1) {
        seen.add(key);

        // Determine entity type
        let entityType: ExtractedEntity['type'] = 'person';
        if (type === 'url') entityType = 'url';
        else if (type === 'email') entityType = 'email';
        else if (type === 'hashtag') entityType = 'hashtag';
        else if (type === 'mention') entityType = 'mention';
        else if (type === 'date') entityType = 'date';
        else if (type === 'properNoun' || type === 'singleName') {
          // Heuristic: if contains common org words, it's an organization
          const orgKeywords = ['Inc', 'Corp', 'Ltd', 'LLC', 'Company', 'Group', 'Association', 'Foundation', 'Institute', 'University', 'Bank', 'News', 'Media', 'SpA', 'Srl', 'Snc'];
          const locationKeywords = ['City', 'Country', 'State', 'Province', 'Island', 'Mountain', 'River', 'Lake', 'Ocean', 'Sea', 'Roma', 'Milano', 'Napoli', 'Torino', 'Firenze', 'Venezia', 'Bologna', 'Genova', 'Palermo', 'Bari'];

          if (orgKeywords.some(kw => normalized.includes(kw))) {
            entityType = 'organization';
          } else if (locationKeywords.some(kw => normalized.includes(kw))) {
            entityType = 'location';
          } else {
            entityType = 'person';
          }
        }

        entities.push({
          text: normalized,
          type: entityType,
          sourceId,
          count: matches.filter(m => m.toLowerCase() === normalized.toLowerCase()).length,
        });
      }
    });
  });

  return entities;
}

function extractTextFromSUR(sur: unknown): string {
  if (!sur || typeof sur !== 'object') return '';

  const texts: string[] = [];
  const surObj = sur as Record<string, unknown>;

  // Extract title
  if (typeof surObj.title === 'string') {
    texts.push(surObj.title);
  }

  // Extract meta description
  if (surObj.meta && typeof surObj.meta === 'object') {
    const meta = surObj.meta as Record<string, unknown>;
    if (typeof meta.description === 'string') {
      texts.push(meta.description);
    }
  }

  // Extract summary
  if (surObj.summary && typeof surObj.summary === 'object') {
    const summary = surObj.summary as Record<string, unknown>;
    if (typeof summary.text === 'string') {
      texts.push(summary.text);
    }
  }

  // Extract content
  if (surObj.content && typeof surObj.content === 'object') {
    const content = surObj.content as Record<string, unknown>;
    if (typeof content.text === 'string') {
      texts.push(content.text);
    }
    if (Array.isArray(content.sections)) {
      content.sections.forEach((section: unknown) => {
        if (section && typeof section === 'object') {
          const sec = section as Record<string, unknown>;
          if (typeof sec.heading === 'string') texts.push(sec.heading);
          if (typeof sec.text === 'string') texts.push(sec.text);
        }
      });
    }
  }

  // Extract link texts
  if (Array.isArray(surObj.links)) {
    surObj.links.forEach((link: unknown) => {
      if (link && typeof link === 'object') {
        const l = link as Record<string, unknown>;
        if (typeof l.text === 'string') texts.push(l.text);
      }
    });
  }

  return texts.join(' ');
}

// ============================================
// GRAPH DATA BUILDERS
// ============================================

function buildSourcesLayer(sources: SURSource[]): GraphData {
  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];
  const linkMap = new Map<string, Set<string>>(); // URL -> Set of source IDs that link to it

  // Create nodes for each source
  sources.forEach((source) => {
    nodes.push({
      id: `source-${source.id}`,
      name: source.title || new URL(source.url).hostname,
      type: 'source',
      layer: 'sources',
      color: LAYER_COLORS.sources.node,
      size: Math.max(5, Math.log(source.originalBytes / 1000) * 3),
      data: source,
    });

    // Extract links from SUR
    const sur = source.sur as Record<string, unknown>;
    if (sur && Array.isArray(sur.links)) {
      sur.links.forEach((link: unknown) => {
        if (link && typeof link === 'object') {
          const l = link as Record<string, unknown>;
          if (typeof l.href === 'string') {
            const href = l.href;
            if (!linkMap.has(href)) {
              linkMap.set(href, new Set());
            }
            linkMap.get(href)!.add(source.id);
          }
        }
      });
    }
  });

  // Create links between sources that share outbound links
  linkMap.forEach((sourceIds, _url) => {
    if (sourceIds.size > 1) {
      const ids = Array.from(sourceIds);
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          // Check if link already exists
          const linkId = `${ids[i]}-${ids[j]}`;
          const reverseLinkId = `${ids[j]}-${ids[i]}`;
          if (!links.some(l =>
            (l.source === `source-${ids[i]}` && l.target === `source-${ids[j]}`) ||
            (l.source === `source-${ids[j]}` && l.target === `source-${ids[i]}`)
          )) {
            links.push({
              source: `source-${ids[i]}`,
              target: `source-${ids[j]}`,
              type: 'shared-link',
              layer: 'sources',
              color: LAYER_COLORS.sources.link,
              width: 1,
            });
          }
        }
      }
    }
  });

  return { nodes, links };
}

function buildStructureLayer(sources: SURSource[]): GraphData {
  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];

  sources.forEach((source) => {
    const sur = source.sur as Record<string, unknown>;
    if (!sur) return;

    const rootId = `struct-${source.id}-root`;

    // Root node (the page itself)
    nodes.push({
      id: rootId,
      name: source.title || 'Document',
      type: 'structure',
      layer: 'structure',
      color: LAYER_COLORS.structure.node, // Consistent green for all structure nodes
      size: 8,
      structureType: 'root',
      data: source,
    });

    // Title node
    if (sur.title) {
      const titleId = `struct-${source.id}-title`;
      nodes.push({
        id: titleId,
        name: String(sur.title).substring(0, 50),
        type: 'structure',
        layer: 'structure',
        color: LAYER_COLORS.structure.node,
        size: 6,
        structureType: 'title',
      });
      links.push({
        source: rootId,
        target: titleId,
        type: 'hierarchy',
        layer: 'structure',
        color: LAYER_COLORS.structure.link,
        width: 2,
      });
    }

    // Meta node
    if (sur.meta && typeof sur.meta === 'object') {
      const metaId = `struct-${source.id}-meta`;
      nodes.push({
        id: metaId,
        name: 'Meta',
        type: 'structure',
        layer: 'structure',
        color: LAYER_COLORS.structure.node,
        size: 4,
        structureType: 'meta',
      });
      links.push({
        source: rootId,
        target: metaId,
        type: 'hierarchy',
        layer: 'structure',
        color: LAYER_COLORS.structure.link,
        width: 1,
      });
    }

    // Summary node
    if (sur.summary) {
      const summaryId = `struct-${source.id}-summary`;
      nodes.push({
        id: summaryId,
        name: 'Summary',
        type: 'structure',
        layer: 'structure',
        color: LAYER_COLORS.structure.node,
        size: 5,
        structureType: 'summary',
      });
      links.push({
        source: rootId,
        target: summaryId,
        type: 'hierarchy',
        layer: 'structure',
        color: LAYER_COLORS.structure.link,
        width: 2,
      });
    }

    // Content node with sections
    if (sur.content && typeof sur.content === 'object') {
      const content = sur.content as Record<string, unknown>;
      const contentId = `struct-${source.id}-content`;
      nodes.push({
        id: contentId,
        name: 'Content',
        type: 'structure',
        layer: 'structure',
        color: LAYER_COLORS.structure.node,
        size: 6,
        structureType: 'content',
      });
      links.push({
        source: rootId,
        target: contentId,
        type: 'hierarchy',
        layer: 'structure',
        color: LAYER_COLORS.structure.link,
        width: 2,
      });

      // Sections
      if (Array.isArray(content.sections)) {
        content.sections.slice(0, 10).forEach((section: unknown, idx: number) => {
          if (section && typeof section === 'object') {
            const sec = section as Record<string, unknown>;
            const sectionId = `struct-${source.id}-section-${idx}`;
            nodes.push({
              id: sectionId,
              name: (sec.heading as string)?.substring(0, 30) || `Section ${idx + 1}`,
              type: 'structure',
              layer: 'structure',
              color: LAYER_COLORS.structure.node,
              size: 3,
              structureType: 'section',
            });
            links.push({
              source: contentId,
              target: sectionId,
              type: 'hierarchy',
              layer: 'structure',
              color: LAYER_COLORS.structure.link,
              width: 1,
            });
          }
        });
      }
    }

    // Links node
    if (Array.isArray(sur.links) && sur.links.length > 0) {
      const linksId = `struct-${source.id}-links`;
      nodes.push({
        id: linksId,
        name: `Links (${sur.links.length})`,
        type: 'structure',
        layer: 'structure',
        color: LAYER_COLORS.structure.node,
        size: 4,
        structureType: 'links',
      });
      links.push({
        source: rootId,
        target: linksId,
        type: 'hierarchy',
        layer: 'structure',
        color: LAYER_COLORS.structure.link,
        width: 1,
      });
    }
  });

  return { nodes, links };
}

function buildEntitiesLayer(sources: SURSource[]): GraphData {
  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];
  const entityMap = new Map<string, { entity: ExtractedEntity; sourceIds: Set<string> }>();

  // Extract entities from all sources
  sources.forEach((source) => {
    const text = extractTextFromSUR(source.sur);
    const entities = extractEntitiesFromText(text, source.id);

    entities.forEach((entity) => {
      const key = `${entity.type}:${entity.text.toLowerCase()}`;
      if (!entityMap.has(key)) {
        entityMap.set(key, { entity, sourceIds: new Set() });
      }
      entityMap.get(key)!.sourceIds.add(source.id);
      entityMap.get(key)!.entity.count += entity.count;
    });
  });

  // Create entity nodes
  entityMap.forEach(({ entity, sourceIds }, key) => {
    // Only include entities that appear in multiple sources or have high count
    if (sourceIds.size >= 1 && entity.count >= 1) {
      const nodeId = `entity-${key}`;
      nodes.push({
        id: nodeId,
        name: entity.text,
        type: 'entity',
        layer: 'entities',
        color: LAYER_COLORS.entities.node, // Use consistent purple for all entities
        size: Math.min(10, 3 + sourceIds.size * 2),
        entityType: entity.type,
        mentions: entity.count,
        data: { entity, sourceIds: Array.from(sourceIds) },
      });

      // Create co-occurrence links between entities from same source
      entityMap.forEach(({ sourceIds: otherSourceIds }, otherKey) => {
        if (key < otherKey) {
          const sharedSources = Array.from(sourceIds).filter(id => otherSourceIds.has(id));
          if (sharedSources.length > 0) {
            links.push({
              source: nodeId,
              target: `entity-${otherKey}`,
              type: 'co-occurrence',
              layer: 'entities',
              color: LAYER_COLORS.entities.link,
              width: Math.min(3, sharedSources.length),
            });
          }
        }
      });
    }
  });

  return { nodes, links };
}

// ============================================
// ICONS
// ============================================

const CloseIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const Graph3DIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M12 3l9 4.5v9L12 21l-9-4.5v-9L12 3z" />
    <path d="M12 12l9-4.5" />
    <path d="M12 12v9" />
    <path d="M12 12L3 7.5" />
  </svg>
);

const Graph2DIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="5" cy="6" r="3" />
    <circle cx="19" cy="6" r="3" />
    <circle cx="12" cy="18" r="3" />
    <line x1="8" y1="6" x2="16" y2="6" />
    <line x1="6.5" y1="8.5" x2="10.5" y2="15.5" />
    <line x1="17.5" y1="8.5" x2="13.5" y2="15.5" />
  </svg>
);

const ZoomInIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
    <line x1="11" y1="8" x2="11" y2="14" />
    <line x1="8" y1="11" x2="14" y2="11" />
  </svg>
);

const ZoomOutIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
    <line x1="8" y1="11" x2="14" y2="11" />
  </svg>
);

const CenterIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v4" />
    <path d="M12 18v4" />
    <path d="M2 12h4" />
    <path d="M18 12h4" />
  </svg>
);

const SourcesIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </svg>
);

const StructureIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M12 2v6" />
    <path d="M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
    <path d="M6 16a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
    <path d="M18 16a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
    <path d="M6 22a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
    <path d="M18 22a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
    <path d="M12 8v4" />
    <path d="M12 12h-6v2" />
    <path d="M12 12h6v2" />
    <path d="M6 16v2" />
    <path d="M18 16v2" />
  </svg>
);

const EntitiesIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
    <circle cx="20" cy="6" r="2" />
    <circle cx="4" cy="6" r="2" />
  </svg>
);

// ============================================
// MAIN COMPONENT
// ============================================

export function SURGraphExplorer({ isOpen, onClose, sources }: SURGraphExplorerProps) {
  const { t } = useTranslation();
  const graphRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hasCenteredRef = useRef(false); // Track if we've done initial centering

  // Layer toggles
  const [showSources, setShowSources] = useState(true);
  const [showStructure, setShowStructure] = useState(true);
  const [showEntities, setShowEntities] = useState(true);

  // View mode
  const [is3D, setIs3D] = useState(true);

  // Selected node for info card
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [showInfoCard, setShowInfoCard] = useState(false);

  // Container dimensions
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });

  // Hide/show BrowserView when modal opens/closes
  useEffect(() => {
    console.log('[SURGraphExplorer] isOpen:', isOpen);

    if (isOpen) {
      // Hide ALL BrowserViews so graph modal is visible
      console.log('[SURGraphExplorer] Hiding all BrowserViews');
      window.surBrowser?.hideAllViews();
    } else {
      // Show the active BrowserView again when modal closes
      console.log('[SURGraphExplorer] Showing active BrowserView');
      window.surBrowser?.showActiveView();
      hasCenteredRef.current = false;
      setSelectedNode(null);
      setShowInfoCard(false);
    }
  }, [isOpen]);

  // Update dimensions on resize
  useEffect(() => {
    if (!containerRef.current || !isOpen) return;

    const updateDimensions = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setDimensions({ width: rect.width, height: rect.height });
      }
    };

    updateDimensions();
    window.addEventListener('resize', updateDimensions);
    return () => window.removeEventListener('resize', updateDimensions);
  }, [isOpen]);

  // Build combined graph data
  const graphData = useMemo(() => {
    const allNodes: GraphNode[] = [];
    const allLinks: GraphLink[] = [];

    if (showSources) {
      const sourcesData = buildSourcesLayer(sources);
      allNodes.push(...sourcesData.nodes);
      allLinks.push(...sourcesData.links);
    }

    if (showStructure) {
      const structureData = buildStructureLayer(sources);
      allNodes.push(...structureData.nodes);
      allLinks.push(...structureData.links);
    }

    if (showEntities) {
      const entitiesData = buildEntitiesLayer(sources);
      allNodes.push(...entitiesData.nodes);
      allLinks.push(...entitiesData.links);
    }

    return { nodes: allNodes, links: allLinks };
  }, [sources, showSources, showStructure, showEntities]);

  // NOTE: Auto-centering is handled ONLY by onEngineStop callback
  // to prevent zoom being reset when user interacts with the graph

  // Graph controls
  const handleZoomIn = useCallback(() => {
    if (graphRef.current) {
      const currentZoom = graphRef.current.zoom?.() || 1;
      graphRef.current.zoom?.(currentZoom * 1.5, 400);
    }
  }, []);

  const handleZoomOut = useCallback(() => {
    if (graphRef.current) {
      const currentZoom = graphRef.current.zoom?.() || 1;
      graphRef.current.zoom?.(currentZoom / 1.5, 400);
    }
  }, []);

  const handleCenter = useCallback(() => {
    if (graphRef.current) {
      graphRef.current.zoomToFit?.(400, 50);
    }
  }, []);

  // Node click handler - show info card
  const handleNodeClick = useCallback((node: GraphNode) => {
    setSelectedNode(node);
    setShowInfoCard(true);
  }, []);

  // Close info card
  const handleCloseInfoCard = useCallback(() => {
    setShowInfoCard(false);
  }, []);

  // Focus on node (without auto-closing info card)
  const handleFocusNode = useCallback((node: GraphNode) => {
    if (graphRef.current) {
      if (is3D) {
        graphRef.current.cameraPosition?.(
          { x: (node as any).x, y: (node as any).y, z: ((node as any).z || 0) + 150 },
          node,
          1000
        );
      } else {
        graphRef.current.centerAt?.((node as any).x, (node as any).y, 1000);
        graphRef.current.zoom?.(2.5, 1000);
      }
    }
  }, [is3D]);

  // Node canvas renderer for 2D
  const nodeCanvasObject = useCallback((node: any, ctx: CanvasRenderingContext2D, globalScale: number) => {
    const label = node.name;
    const fontSize = 12 / globalScale;
    ctx.font = `${fontSize}px Inter, sans-serif`;

    // Draw node circle
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.size, 0, 2 * Math.PI);
    ctx.fillStyle = node.color;
    ctx.fill();

    // Draw border if selected
    if (selectedNode?.id === node.id) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2 / globalScale;
      ctx.stroke();
    }

    // Draw label
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';

    // Truncate label
    const maxLength = 15;
    const displayLabel = label.length > maxLength ? label.substring(0, maxLength) + '...' : label;
    ctx.fillText(displayLabel, node.x, node.y + node.size + fontSize);
  }, [selectedNode]);

  if (!isOpen) return null;

  const GraphComponent = is3D ? ForceGraph3D : ForceGraph2D;

  return (
    <div className="graph-explorer-overlay">
      <div className="graph-explorer-modal">
        {/* Header */}
        <div className="graph-explorer-header">
          <div className="graph-explorer-title">
            <span className="graph-icon">🔮</span>
            <h2>{t('graph.title')}</h2>
          </div>

          {/* Layer toggles */}
          <div className="graph-layer-toggles">
            <label className={`layer-toggle sources ${showSources ? 'active' : ''}`}>
              <input
                type="checkbox"
                checked={showSources}
                onChange={(e) => setShowSources(e.target.checked)}
              />
              <SourcesIcon />
              <span>{t('graph.layers.sources')}</span>
            </label>
            <label className={`layer-toggle structure ${showStructure ? 'active' : ''}`}>
              <input
                type="checkbox"
                checked={showStructure}
                onChange={(e) => setShowStructure(e.target.checked)}
              />
              <StructureIcon />
              <span>{t('graph.layers.structure')}</span>
            </label>
            <label className={`layer-toggle entities ${showEntities ? 'active' : ''}`}>
              <input
                type="checkbox"
                checked={showEntities}
                onChange={(e) => setShowEntities(e.target.checked)}
              />
              <EntitiesIcon />
              <span>{t('graph.layers.entities')}</span>
            </label>
          </div>

          {/* View toggle */}
          <div className="graph-view-toggle">
            <button
              className={`view-btn ${!is3D ? 'active' : ''}`}
              onClick={() => setIs3D(false)}
              title="2D View"
            >
              <Graph2DIcon />
              <span>2D</span>
            </button>
            <button
              className={`view-btn ${is3D ? 'active' : ''}`}
              onClick={() => setIs3D(true)}
              title="3D View"
            >
              <Graph3DIcon />
              <span>3D</span>
            </button>
          </div>

          <button className="graph-close-btn" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        {/* Graph container */}
        <div className="graph-explorer-content" ref={containerRef}>
          {sources.length === 0 ? (
            <div className="graph-empty-state">
              <span className="empty-icon">🔍</span>
              <p>{t('graph.empty.title')}</p>
              <span>{t('graph.empty.subtitle')}</span>
            </div>
          ) : (
            <GraphComponent
              ref={graphRef}
              graphData={graphData}
              width={dimensions.width}
              height={dimensions.height}
              nodeId="id"
              nodeLabel="name"
              nodeColor="color"
              nodeVal="size"
              linkSource="source"
              linkTarget="target"
              linkColor="color"
              linkWidth={(link: any) => link.width || 2}
              linkOpacity={0.8}
              linkCurvature={0.2}
              linkDirectionalParticles={2}
              linkDirectionalParticleWidth={2}
              linkDirectionalParticleSpeed={0.005}
              backgroundColor="#0a0a0f"
              onNodeClick={handleNodeClick}
              nodeCanvasObject={is3D ? undefined : nodeCanvasObject}
              enableNodeDrag={true}
              enableZoomInteraction={true}
              enablePanInteraction={true}
              cooldownTicks={100}
              d3AlphaDecay={0.02}
              d3VelocityDecay={0.3}
              warmupTicks={50}
              onEngineStop={() => {
                // Center ONLY ONCE on very first stabilization after modal opens
                // This flag is reset when modal closes (see useEffect above)
                if (!hasCenteredRef.current && graphRef.current) {
                  hasCenteredRef.current = true; // Set BEFORE calling zoomToFit
                  setTimeout(() => {
                    graphRef.current?.zoomToFit?.(400, 80);
                  }, 100);
                }
              }}
            />
          )}
        </div>

        {/* Footer with controls and stats */}
        <div className="graph-explorer-footer">
          <div className="graph-controls">
            <button className="graph-control-btn" onClick={handleZoomIn} title={t('graph.controls.zoomIn')}>
              <ZoomInIcon />
            </button>
            <button className="graph-control-btn" onClick={handleZoomOut} title={t('graph.controls.zoomOut')}>
              <ZoomOutIcon />
            </button>
            <button className="graph-control-btn" onClick={handleCenter} title={t('graph.controls.center')}>
              <CenterIcon />
            </button>
          </div>

          <div className="graph-stats">
            <span className="graph-stat">
              <strong>{graphData.nodes.length}</strong> {t('graph.stats.nodes')}
            </span>
            <span className="graph-stat">
              <strong>{graphData.links.length}</strong> {t('graph.stats.links')}
            </span>
          </div>

          {/* Selected node quick info */}
          {selectedNode && (
            <div className="graph-selected-node" onClick={() => setShowInfoCard(true)}>
              <span className="selected-node-type" style={{ backgroundColor: selectedNode.color }}>
                {selectedNode.layer}
              </span>
              <span className="selected-node-name">{selectedNode.name}</span>
              {selectedNode.entityType && (
                <span className="selected-node-entity-type">{selectedNode.entityType}</span>
              )}
            </div>
          )}
        </div>

        {/* Info Card - Floating panel with node details */}
        {showInfoCard && selectedNode && (
          <div className="graph-info-card">
            <div className="info-card-header">
              <div className="info-card-type" style={{ backgroundColor: selectedNode.color }}>
                {selectedNode.layer === 'sources' && <SourcesIcon />}
                {selectedNode.layer === 'structure' && <StructureIcon />}
                {selectedNode.layer === 'entities' && <EntitiesIcon />}
                <span>{selectedNode.layer}</span>
              </div>
              <button className="info-card-close" onClick={handleCloseInfoCard}>
                <CloseIcon />
              </button>
            </div>

            <div className="info-card-content">
              <h3 className="info-card-title">{selectedNode.name}</h3>

              {/* Source node details */}
              {selectedNode.layer === 'sources' && selectedNode.data && (
                <div className="info-card-details">
                  <div className="info-card-row">
                    <span className="info-label">URL</span>
                    <a
                      href={(selectedNode.data as SURSource).url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="info-value info-link"
                    >
                      {(selectedNode.data as SURSource).url}
                    </a>
                  </div>
                  <div className="info-card-row">
                    <span className="info-label">{t('stats.original')}</span>
                    <span className="info-value">
                      {Math.round((selectedNode.data as SURSource).originalBytes / 1024)} KB
                    </span>
                  </div>
                  <div className="info-card-row">
                    <span className="info-label">SUR</span>
                    <span className="info-value">
                      {Math.round((selectedNode.data as SURSource).surBytes / 1024)} KB
                    </span>
                  </div>
                  <div className="info-card-row">
                    <span className="info-label">{t('stats.compressed')}</span>
                    <span className="info-value info-highlight">
                      {Math.round((1 - (selectedNode.data as SURSource).surBytes / (selectedNode.data as SURSource).originalBytes) * 100)}%
                    </span>
                  </div>
                </div>
              )}

              {/* Structure node details */}
              {selectedNode.layer === 'structure' && (
                <div className="info-card-details">
                  <div className="info-card-row">
                    <span className="info-label">{t('graph.infoCard.type')}</span>
                    <span className="info-value info-tag">{selectedNode.structureType}</span>
                  </div>
                  {selectedNode.data && (selectedNode.data as SURSource).url && (
                    <div className="info-card-row">
                      <span className="info-label">{t('graph.infoCard.source')}</span>
                      <span className="info-value">{(selectedNode.data as SURSource).title}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Entity node details */}
              {selectedNode.layer === 'entities' && (
                <div className="info-card-details">
                  <div className="info-card-row">
                    <span className="info-label">{t('graph.infoCard.entityType')}</span>
                    <span className="info-value info-tag">{selectedNode.entityType}</span>
                  </div>
                  {selectedNode.mentions && (
                    <div className="info-card-row">
                      <span className="info-label">{t('graph.infoCard.mentions')}</span>
                      <span className="info-value">{selectedNode.mentions}</span>
                    </div>
                  )}
                  {selectedNode.data && (
                    <div className="info-card-row">
                      <span className="info-label">{t('sources.sources')}</span>
                      <span className="info-value">
                        {((selectedNode.data as any).sourceIds as string[])?.length || 0}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="info-card-actions">
              <button
                className="info-card-btn"
                onClick={() => handleFocusNode(selectedNode)}
              >
                <CenterIcon />
                <span>{t('graph.controls.focus')}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default SURGraphExplorer;
