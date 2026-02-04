/**
 * Conversation Context Manager
 *
 * Manages SUR sources and context for each conversation.
 * Enables follow-up questions to use previously fetched content
 * without re-fetching, saving tokens and improving response time.
 *
 * @module main/conversation-context
 */

import { SURResponse, ConversionResult } from './slim-client.js';

/**
 * SUR source cached for a conversation
 */
export interface CachedSURSource {
  id: string;
  url: string;
  title: string;
  originalBytes: number;
  surBytes: number;
  sur: SURResponse;
  fetchedAt: Date;
  usageCount: number;
}

/**
 * Conversation context containing messages and SUR sources
 */
export interface ConversationContext {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  sources: Map<string, CachedSURSource>;
  messageCount: number;
  totalTokensSaved: number;
}

/**
 * Statistics for a conversation
 */
export interface ConversationStats {
  id: string;
  sourceCount: number;
  totalOriginalBytes: number;
  totalSurBytes: number;
  totalTokensSaved: number;
  messageCount: number;
  ageMs: number;
}

export class ConversationContextManager {
  private contexts: Map<string, ConversationContext> = new Map();
  private maxContextAge: number = 30 * 60 * 1000; // 30 minutes
  private maxSourcesPerContext: number = 50;
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor() {
    // Start cleanup timer
    this.cleanupInterval = setInterval(() => {
      this.cleanupOldContexts();
    }, 5 * 60 * 1000); // Every 5 minutes

    console.log('[ConversationContext] Manager initialized');
  }

  /**
   * Get or create a conversation context
   */
  getContext(conversationId: string): ConversationContext {
    let context = this.contexts.get(conversationId);

    if (!context) {
      context = {
        id: conversationId,
        createdAt: new Date(),
        updatedAt: new Date(),
        sources: new Map(),
        messageCount: 0,
        totalTokensSaved: 0,
      };
      this.contexts.set(conversationId, context);
      console.log(`[ConversationContext] Created new context: ${conversationId}`);
    }

    return context;
  }

  /**
   * Add a SUR source to the conversation context
   */
  addSource(
    conversationId: string,
    url: string,
    result: ConversionResult
  ): CachedSURSource {
    const context = this.getContext(conversationId);

    // Check if we already have this URL
    const existingSource = context.sources.get(url);
    if (existingSource) {
      existingSource.usageCount++;
      return existingSource;
    }

    // Enforce max sources limit
    if (context.sources.size >= this.maxSourcesPerContext) {
      // Remove oldest source
      const oldest = this.findOldestSource(context);
      if (oldest) {
        context.sources.delete(oldest.url);
        console.log(`[ConversationContext] Removed oldest source: ${oldest.url}`);
      }
    }

    const source: CachedSURSource = {
      id: this.generateId(),
      url,
      title: result.sur.meta?.title || url,
      originalBytes: result.metrics.originalBytes,
      surBytes: result.metrics.surBytes,
      sur: result.sur,
      fetchedAt: new Date(),
      usageCount: 1,
    };

    context.sources.set(url, source);
    context.updatedAt = new Date();

    console.log(`[ConversationContext] Added source to ${conversationId}: ${url}`);

    return source;
  }

  /**
   * Add multiple SUR sources at once
   */
  addSources(
    conversationId: string,
    results: Array<{ url: string; result: ConversionResult }>
  ): CachedSURSource[] {
    return results.map(({ url, result }) => this.addSource(conversationId, url, result));
  }

  /**
   * Get all sources for a conversation
   */
  getSources(conversationId: string): CachedSURSource[] {
    const context = this.contexts.get(conversationId);
    if (!context) return [];
    return Array.from(context.sources.values());
  }

  /**
   * Get a specific source by URL
   */
  getSource(conversationId: string, url: string): CachedSURSource | undefined {
    const context = this.contexts.get(conversationId);
    if (!context) return undefined;
    return context.sources.get(url);
  }

  /**
   * Build context string for LLM from SUR sources
   * Returns a summarized view of all sources suitable for AI context
   */
  buildContextForLLM(conversationId: string): string {
    const sources = this.getSources(conversationId);

    if (sources.length === 0) {
      return '';
    }

    let context = '## Contesto SUR (fonti web precedentemente recuperate)\n\n';

    for (const source of sources) {
      context += `### ${source.title}\n`;
      context += `URL: ${source.url}\n`;

      // Add summary if available
      if (source.sur.summary) {
        context += `\n${JSON.stringify(source.sur.summary)}\n`;
      }

      // Add content preview
      if (source.sur.content) {
        const contentStr = JSON.stringify(source.sur.content);
        context += `\nContenuto: ${contentStr.substring(0, 500)}...\n`;
      }

      context += '\n---\n\n';
    }

    return context;
  }

  /**
   * Increment message count for a conversation
   */
  incrementMessageCount(conversationId: string): void {
    const context = this.getContext(conversationId);
    context.messageCount++;
    context.updatedAt = new Date();
  }

  /**
   * Add to total tokens saved
   */
  addTokensSaved(conversationId: string, tokens: number): void {
    const context = this.getContext(conversationId);
    context.totalTokensSaved += tokens;
  }

  /**
   * Get statistics for a conversation
   */
  getStats(conversationId: string): ConversationStats | null {
    const context = this.contexts.get(conversationId);
    if (!context) return null;

    const sources = Array.from(context.sources.values());

    return {
      id: conversationId,
      sourceCount: sources.length,
      totalOriginalBytes: sources.reduce((sum, s) => sum + s.originalBytes, 0),
      totalSurBytes: sources.reduce((sum, s) => sum + s.surBytes, 0),
      totalTokensSaved: context.totalTokensSaved,
      messageCount: context.messageCount,
      ageMs: Date.now() - context.createdAt.getTime(),
    };
  }

  /**
   * Get all active conversations
   */
  getActiveConversations(): string[] {
    return Array.from(this.contexts.keys());
  }

  /**
   * Clear a specific conversation
   */
  clearConversation(conversationId: string): boolean {
    const deleted = this.contexts.delete(conversationId);
    if (deleted) {
      console.log(`[ConversationContext] Cleared context: ${conversationId}`);
    }
    return deleted;
  }

  /**
   * Clear all conversations
   */
  clearAll(): void {
    const count = this.contexts.size;
    this.contexts.clear();
    console.log(`[ConversationContext] Cleared all ${count} contexts`);
  }

  /**
   * Cleanup old contexts
   */
  private cleanupOldContexts(): void {
    const now = Date.now();
    let cleaned = 0;

    for (const [id, context] of this.contexts) {
      const age = now - context.updatedAt.getTime();
      if (age > this.maxContextAge) {
        this.contexts.delete(id);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      console.log(`[ConversationContext] Cleaned up ${cleaned} old contexts`);
    }
  }

  /**
   * Find the oldest source in a context
   */
  private findOldestSource(context: ConversationContext): CachedSURSource | null {
    let oldest: CachedSURSource | null = null;

    for (const source of context.sources.values()) {
      if (!oldest || source.fetchedAt < oldest.fetchedAt) {
        oldest = source;
      }
    }

    return oldest;
  }

  /**
   * Generate a unique ID
   */
  private generateId(): string {
    return Math.random().toString(36).substring(2, 11);
  }

  /**
   * Cleanup on destroy
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.contexts.clear();
    console.log('[ConversationContext] Manager destroyed');
  }
}

// Export singleton instance
export const conversationContext = new ConversationContextManager();
