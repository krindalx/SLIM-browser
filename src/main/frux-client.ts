/**
 * FRUX Client - Communication with FRUX API
 *
 * Handles HTTP requests to the FRUX /smart endpoint for AI-powered
 * chat with automatic web search capabilities.
 *
 * @module main/frux-client
 */

import * as https from 'https';
import * as http from 'http';

// Default FRUX API URL
const DEFAULT_FRUX_API_URL = 'https://api.frux.pro';

/**
 * Detected intent from FRUX Smart Router
 */
export interface DetectedIntent {
  service: string;
  confidence: number;
  reasoning: string;
  suggestedParams?: Record<string, unknown>;
  clarificationNeeded?: string;
}

/**
 * Metrics from FRUX processing
 */
export interface SmartMetrics {
  totalTimeMs: number;
  intentDetectionTimeMs: number;
  serviceExecutionTimeMs: number;
  intentDetectionCost: number;
  serviceExecutionCost: number;
  totalCost: number;
  tokensUsed: {
    intentDetection: number;
    serviceExecution: number;
    total: number;
    input?: number;
    output?: number;
  };
  tokensSaved?: number;
  savingsPercentage?: number;
}

/**
 * Web search result from Tavily (embedded in FRUX response)
 */
export interface WebSearchResult {
  title: string;
  url: string;
  content: string;
  score: number;
}

/**
 * FRUX Smart response
 */
export interface SmartResponse {
  success: boolean;
  detectedIntent: DetectedIntent;
  routedTo: string;
  result: {
    message: string;
    model?: string;
    webSearch?: {
      query: string;
      results: WebSearchResult[];
      answer?: string;
    };
    tokensSaved?: number;
    [key: string]: unknown;
  };
  metrics: SmartMetrics;
  error?: string;
  errorCode?: string;
}

/**
 * Chat message for conversation
 */
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  webSearchResults?: WebSearchResult[];
}

export class FRUXClient {
  private baseUrl: string;
  private apiKey: string | null;
  private timeout: number = 60000; // 60 seconds (longer for AI processing)

  constructor(baseUrl?: string, apiKey?: string) {
    this.baseUrl = baseUrl || process.env.FRUX_API_URL || DEFAULT_FRUX_API_URL;
    this.apiKey = apiKey || process.env.FRUX_API_KEY || null;
    console.log(`[FRUXClient] Initialized with URL: ${this.baseUrl}`);
    console.log(`[FRUXClient] API Key: ${this.apiKey ? 'configured' : 'not configured'}`);
  }

  /**
   * Send a message to FRUX /smart endpoint
   */
  async sendMessage(
    message: string,
    options: {
      conversationId?: string;
      language?: string;
      preferLocal?: boolean;
    } = {}
  ): Promise<SmartResponse> {
    const url = new URL('/api/v1/smart', this.baseUrl);

    // Build body - only include conversationId if provided
    const body: Record<string, unknown> = {
      message,
      language: options.language || 'it', // Default to Italian
      preferLocal: options.preferLocal ?? true, // Use local Qwen when available
    };

    // Only add conversationId if it's a valid UUID (not for standalone chats)
    if (options.conversationId) {
      body.conversationId = options.conversationId;
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      // Add auth if configured
      if (this.apiKey) {
        headers['Authorization'] = `Bearer ${this.apiKey}`;
      }

      const response = await this.fetch(url.toString(), {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });

      const data = JSON.parse(response) as SmartResponse;

      if (!data.success) {
        throw new Error(data.error || 'FRUX request failed');
      }

      return data;
    } catch (error) {
      console.error('[FRUXClient] Send message error:', error);
      throw error;
    }
  }

  /**
   * Direct chat without intent detection
   */
  async chat(
    message: string,
    conversationId?: string
  ): Promise<SmartResponse> {
    const url = new URL('/api/v1/smart/chat', this.baseUrl);

    const body = {
      message,
      conversationId,
    };

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (this.apiKey) {
        headers['Authorization'] = `Bearer ${this.apiKey}`;
      }

      const response = await this.fetch(url.toString(), {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });

      return JSON.parse(response) as SmartResponse;
    } catch (error) {
      console.error('[FRUXClient] Chat error:', error);
      throw error;
    }
  }

  /**
   * Check health of FRUX API
   */
  async checkHealth(): Promise<{
    online: boolean;
    latencyMs: number;
    capabilities?: {
      chat: boolean;
      vision: boolean;
      document: boolean;
      data: boolean;
      video: boolean;
      localLLM: boolean;
      localVision: boolean;
    };
    error?: string;
  }> {
    const startTime = Date.now();

    try {
      const url = new URL('/api/v1/smart/health', this.baseUrl);
      const response = await this.fetch(url.toString(), {
        method: 'GET',
        timeout: 5000,
      });

      const latencyMs = Date.now() - startTime;
      const data = JSON.parse(response);

      return {
        online: data.success && data.data?.status === 'healthy',
        latencyMs,
        capabilities: data.data?.capabilities,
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
   * Update the base URL
   */
  setBaseUrl(url: string): void {
    this.baseUrl = url;
    console.log(`[FRUXClient] Base URL updated to: ${url}`);
  }

  /**
   * Set API key
   */
  setApiKey(key: string): void {
    this.apiKey = key;
    console.log('[FRUXClient] API key updated');
  }

  /**
   * Check if API key is configured
   */
  hasApiKey(): boolean {
    return !!this.apiKey && this.apiKey.length > 0;
  }

  /**
   * Internal fetch using Node's https module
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

      if (options.body) {
        request.write(options.body);
      }

      request.end();
    });
  }
}

// Export singleton instance
export const fruxClient = new FRUXClient();
