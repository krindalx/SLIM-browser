/**
 * SearchEngine - Web search integration for SUR Browser
 *
 * Uses DuckDuckGo HTML search (no API key required)
 *
 * @module main/search-engine
 */

import * as https from 'https';
import * as http from 'http';

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface SearchResponse {
  query: string;
  results: SearchResult[];
  error?: string;
}

/**
 * SearchEngine class for web search functionality
 */
export class SearchEngine {
  private userAgent =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

  constructor() {
    console.log('[SearchEngine] Initialized');
  }

  /**
   * Search the web using DuckDuckGo
   */
  async search(query: string, maxResults = 10): Promise<SearchResponse> {
    console.log(`[SearchEngine] Searching for: "${query}"`);

    try {
      const html = await this.fetchDuckDuckGo(query);
      const results = this.parseResults(html, maxResults);

      console.log(`[SearchEngine] Found ${results.length} results`);

      return {
        query,
        results,
      };
    } catch (error) {
      console.error('[SearchEngine] Search failed:', error);
      return {
        query,
        results: [],
        error: error instanceof Error ? error.message : 'Search failed',
      };
    }
  }

  /**
   * Fetch DuckDuckGo HTML search results
   */
  private fetchDuckDuckGo(query: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const encodedQuery = encodeURIComponent(query);
      const url = `https://html.duckduckgo.com/html/?q=${encodedQuery}`;

      const options: https.RequestOptions = {
        method: 'GET',
        headers: {
          'User-Agent': this.userAgent,
          Accept:
            'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
        },
        timeout: 10000,
      };

      const req = https.request(url, options, (res: http.IncomingMessage) => {
        let data = '';

        res.on('data', (chunk: Buffer) => {
          data += chunk.toString();
        });

        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            resolve(data);
          } else {
            reject(new Error(`HTTP ${res.statusCode}`));
          }
        });
      });

      req.on('error', (error: Error) => {
        reject(error);
      });

      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Request timeout'));
      });

      req.end();
    });
  }

  /**
   * Parse DuckDuckGo HTML results
   */
  private parseResults(html: string, maxResults: number): SearchResult[] {
    const results: SearchResult[] = [];

    // DuckDuckGo HTML results are in div.result elements
    // Each result has:
    // - a.result__a (title + URL)
    // - a.result__snippet (description)

    // Match result blocks
    const resultRegex =
      /<div[^>]*class="[^"]*result[^"]*"[^>]*>[\s\S]*?<\/div>\s*<\/div>/gi;
    const blocks = html.match(resultRegex) || [];

    for (const block of blocks) {
      if (results.length >= maxResults) break;

      // Extract URL from result__a
      const urlMatch = block.match(
        /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>/i
      );
      // Extract title
      const titleMatch = block.match(
        /<a[^>]*class="[^"]*result__a[^"]*"[^>]*>([^<]+)<\/a>/i
      );
      // Extract snippet
      const snippetMatch = block.match(
        /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([^<]+)</i
      );

      if (urlMatch && titleMatch) {
        let url = urlMatch[1];

        // DuckDuckGo wraps URLs in a redirect, extract the actual URL
        const uddgMatch = url.match(/uddg=([^&]+)/);
        if (uddgMatch) {
          url = decodeURIComponent(uddgMatch[1]);
        }

        // Skip non-http URLs
        if (!url.startsWith('http')) continue;

        results.push({
          title: this.decodeHtmlEntities(titleMatch[1].trim()),
          url: url,
          snippet: snippetMatch
            ? this.decodeHtmlEntities(snippetMatch[1].trim())
            : '',
        });
      }
    }

    // Fallback: try simpler pattern if no results found
    if (results.length === 0) {
      const simplePattern =
        /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/gi;
      let match;

      while (
        (match = simplePattern.exec(html)) !== null &&
        results.length < maxResults
      ) {
        let url = match[1];

        const uddgMatch = url.match(/uddg=([^&]+)/);
        if (uddgMatch) {
          url = decodeURIComponent(uddgMatch[1]);
        }

        if (url.startsWith('http')) {
          results.push({
            title: this.decodeHtmlEntities(match[2].trim()),
            url: url,
            snippet: '',
          });
        }
      }
    }

    return results;
  }

  /**
   * Decode HTML entities
   */
  private decodeHtmlEntities(text: string): string {
    return text
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, ' ');
  }
}

// Singleton instance
let searchEngineInstance: SearchEngine | null = null;

export function getSearchEngine(): SearchEngine {
  if (!searchEngineInstance) {
    searchEngineInstance = new SearchEngine();
  }
  return searchEngineInstance;
}
