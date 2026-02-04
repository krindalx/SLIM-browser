/**
 * SLIM Client - Communication with SWR Proxy
 *
 * Handles HTTP requests to the SWR Proxy service for converting
 * HTML content to SUR format.
 *
 * @module main/slim-client
 */

import * as https from 'https';
import * as http from 'http';

// Default SWR Proxy URL
const DEFAULT_SWR_PROXY_URL = 'https://swrproxy.frux.pro';

export interface SURResponse {
  sur_version: string;
  request: {
    url: string;
    level: number;
    media_level: number;
  };
  caps?: unknown;
  cache?: {
    generated_at: string;
    ttl_seconds: number;
    hash: string;
    status: string;
  };
  meta?: {
    title: string;
    description?: string;
    content_type: string;
    canonical_url: string;
    content_hash: string;
  };
  nav?: unknown;
  index?: unknown;
  summary?: unknown;
  content?: unknown;
  struct?: unknown;
  struct_full?: unknown;
  media_meta?: unknown;
  media_desc?: unknown;
  error?: {
    code: string;
    message: string;
  };
  _source?: string;
  _implemented?: string[];
  _warnings?: string[];
}

export interface ConversionResult {
  sur: SURResponse;
  metrics: {
    originalBytes: number;
    surBytes: number;
    processingMs: number;
    compressionRatio: number;
  };
}

export interface HealthStatus {
  online: boolean;
  latencyMs: number;
  version?: string;
  error?: string;
}

export class SLIMClient {
  private baseUrl: string;
  private timeout: number = 30000; // 30 seconds

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || process.env.SWR_PROXY_URL || DEFAULT_SWR_PROXY_URL;
    console.log(`[SLIMClient] Initialized with URL: ${this.baseUrl}`);
  }

  /**
   * Convert pre-rendered HTML to SUR format using POST /sur
   */
  async convertHTML(html: string, level: number = 5, sourceUrl?: string): Promise<ConversionResult> {
    const startTime = Date.now();
    const originalBytes = Buffer.byteLength(html, 'utf-8');

    // Build URL with query parameters
    const url = new URL('/sur', this.baseUrl);
    url.searchParams.set('l', level.toString());
    if (sourceUrl) {
      url.searchParams.set('source_url', sourceUrl);
    }

    try {
      const response = await this.fetch(url.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'text/html',
        },
        body: html,
      });

      const sur = JSON.parse(response) as SURResponse;
      const processingMs = Date.now() - startTime;
      const surBytes = Buffer.byteLength(response, 'utf-8');

      // Check for error response
      if (sur.error) {
        throw new Error(`SWR Proxy error: ${sur.error.message}`);
      }

      return {
        sur,
        metrics: {
          originalBytes,
          surBytes,
          processingMs,
          compressionRatio: surBytes / originalBytes,
        },
      };
    } catch (error) {
      console.error('[SLIMClient] Convert HTML error:', error);
      throw error;
    }
  }

  /**
   * Convert URL to SUR format using GET /sur (server-side fetch)
   */
  async convertURL(targetUrl: string, level: number = 5): Promise<ConversionResult> {
    const startTime = Date.now();

    // Build URL with query parameters
    const url = new URL('/sur', this.baseUrl);
    url.searchParams.set('u', targetUrl);
    url.searchParams.set('l', level.toString());

    try {
      const response = await this.fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Accept': 'application/sur+json',
        },
      });

      const sur = JSON.parse(response) as SURResponse;
      const processingMs = Date.now() - startTime;
      const surBytes = Buffer.byteLength(response, 'utf-8');

      // Check for error response
      if (sur.error) {
        throw new Error(`SWR Proxy error: ${sur.error.message}`);
      }

      return {
        sur,
        metrics: {
          originalBytes: 0, // We don't know original size with GET
          surBytes,
          processingMs,
          compressionRatio: 0,
        },
      };
    } catch (error) {
      console.error('[SLIMClient] Convert URL error:', error);
      throw error;
    }
  }

  /**
   * Check health of SWR Proxy service
   */
  async checkHealth(): Promise<HealthStatus> {
    const startTime = Date.now();

    try {
      const url = new URL('/health', this.baseUrl);
      const response = await this.fetch(url.toString(), {
        method: 'GET',
        timeout: 5000, // Short timeout for health check
      });

      const latencyMs = Date.now() - startTime;
      const data = JSON.parse(response);

      return {
        online: true,
        latencyMs,
        version: data.version,
      };
    } catch (error) {
      const latencyMs = Date.now() - startTime;
      return {
        online: false,
        latencyMs,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Get capabilities from SWR Proxy
   */
  async getCapabilities(): Promise<unknown> {
    const url = new URL('/.well-known/sur', this.baseUrl);

    try {
      const response = await this.fetch(url.toString(), {
        method: 'GET',
      });

      return JSON.parse(response);
    } catch (error) {
      console.error('[SLIMClient] Get capabilities error:', error);
      throw error;
    }
  }

  /**
   * Update the base URL
   */
  setBaseUrl(url: string): void {
    this.baseUrl = url;
    console.log(`[SLIMClient] Base URL updated to: ${url}`);
  }

  /**
   * Get current base URL
   */
  getBaseUrl(): string {
    return this.baseUrl;
  }

  /**
   * Internal fetch using Node's https module (more reliable than Electron's net)
   */
  private fetch(url: string, options: {
    method: string;
    headers?: Record<string, string>;
    body?: string;
    timeout?: number;
  }): Promise<string> {
    return new Promise((resolve, reject) => {
      const parsedUrl = new URL(url);
      const isHttps = parsedUrl.protocol === 'https:';
      const httpModule = isHttps ? https : http;

      const requestOptions: https.RequestOptions = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (isHttps ? 443 : 80),
        path: parsedUrl.pathname + parsedUrl.search,
        method: options.method,
        headers: options.headers || {},
        timeout: options.timeout || this.timeout,
      };

      const request = httpModule.request(requestOptions, (response) => {
        let responseData = '';

        response.on('data', (chunk) => {
          responseData += chunk.toString();
        });

        response.on('end', () => {
          if (response.statusCode && response.statusCode >= 400) {
            reject(new Error(`HTTP ${response.statusCode}: ${responseData}`));
          } else {
            resolve(responseData);
          }
        });
      });

      request.on('error', (error: Error) => {
        reject(error);
      });

      request.on('timeout', () => {
        request.destroy();
        reject(new Error(`Request timeout after ${options.timeout || this.timeout}ms`));
      });

      // Send body if provided
      if (options.body) {
        request.write(options.body);
      }

      request.end();
    });
  }
}

// Export singleton instance
export const slimClient = new SLIMClient();
