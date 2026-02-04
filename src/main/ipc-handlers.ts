/**
 * IPC Handlers - Main process IPC communication
 *
 * Registers all IPC handlers for communication between main and renderer processes.
 * Handles tab management, navigation, SLIM conversion, and settings.
 *
 * @module main/ipc-handlers
 */

import { ipcMain, BrowserWindow, app } from 'electron';
import { browserViewPool, TabInfo, BackgroundConversionResult, BrowserBounds, CapturedDOMResult } from './browser-view-pool.js';
import { sessionManager } from './session-manager.js';
import { slimClient } from './slim-client.js';
import { fruxClient, WebSearchResult } from './frux-client.js';
import { conversationContext, CachedSURSource } from './conversation-context.js';
import { getSearchEngine, SearchResult } from './search-engine.js';

// Type for SWR Proxy URL (loaded from env)
const SWR_PROXY_URL = process.env.SWR_PROXY_URL || 'https://swrproxy.frux.pro';

/**
 * Register all IPC handlers
 */
export function registerIPCHandlers(mainWindow: BrowserWindow): void {
  // Initialize browser view pool
  browserViewPool.initialize(mainWindow);

  // =========================================================================
  // App Info
  // =========================================================================

  ipcMain.handle('app:version', () => {
    return app.getVersion();
  });

  ipcMain.handle('app:info', () => {
    return {
      version: app.getVersion(),
      name: app.getName(),
      platform: process.platform,
      arch: process.arch,
      electron: process.versions.electron,
      chrome: process.versions.chrome,
    };
  });

  // =========================================================================
  // Tab Management
  // =========================================================================

  ipcMain.handle('tab:create', (_event, url?: string) => {
    const tabId = browserViewPool.createTab(url || 'about:blank');
    return browserViewPool.getTabInfo(tabId);
  });

  ipcMain.handle('tab:close', (_event, tabId: string) => {
    return browserViewPool.closeTab(tabId);
  });

  ipcMain.handle('tab:switch', (_event, tabId: string) => {
    return browserViewPool.switchToTab(tabId);
  });

  ipcMain.handle('tab:get', (_event, tabId: string) => {
    return browserViewPool.getTabInfo(tabId);
  });

  ipcMain.handle('tab:getAll', () => {
    return browserViewPool.getAllTabs();
  });

  ipcMain.handle('tab:getActive', () => {
    const activeId = browserViewPool.getActiveTabId();
    if (!activeId) return null;
    return browserViewPool.getTabInfo(activeId);
  });

  // =========================================================================
  // Navigation
  // =========================================================================

  ipcMain.handle('nav:go', (_event, tabId: string, url: string) => {
    return browserViewPool.navigate(tabId, url);
  });

  ipcMain.handle('nav:back', (_event, tabId: string) => {
    return browserViewPool.goBack(tabId);
  });

  ipcMain.handle('nav:forward', (_event, tabId: string) => {
    return browserViewPool.goForward(tabId);
  });

  ipcMain.handle('nav:reload', (_event, tabId: string) => {
    return browserViewPool.reload(tabId);
  });

  ipcMain.handle('nav:stop', (_event, tabId: string) => {
    return browserViewPool.stop(tabId);
  });

  // =========================================================================
  // SLIM/SUR Conversion
  // =========================================================================

  ipcMain.handle('slim:convert', async (_event, tabId: string, level: number = 5) => {
    try {
      // Get tab info for source URL
      const tabInfo = browserViewPool.getTabInfo(tabId);
      if (!tabInfo) {
        throw new Error(`Tab ${tabId} not found`);
      }

      // Extract rendered HTML from the tab
      const html = await browserViewPool.extractHTML(tabId);

      // Send to SWR Proxy for conversion
      const result = await slimClient.convertHTML(html, level, tabInfo.url);

      return { success: true, data: result };
    } catch (error) {
      console.error('[IPC] SLIM conversion error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  });

  ipcMain.handle('slim:convertUrl', async (_event, url: string, level: number = 5) => {
    try {
      const result = await slimClient.convertURL(url, level);
      return { success: true, data: result };
    } catch (error) {
      console.error('[IPC] SLIM URL conversion error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  });

  ipcMain.handle('slim:health', async () => {
    return slimClient.checkHealth();
  });

  // =========================================================================
  // Web Search
  // =========================================================================

  ipcMain.handle('search:web', async (_event, query: string, maxResults: number = 10) => {
    try {
      const searchEngine = getSearchEngine();
      const response = await searchEngine.search(query, maxResults);
      return { success: true, data: response };
    } catch (error) {
      console.error('[IPC] Search error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Search failed',
      };
    }
  });

  ipcMain.handle(
    'search:convert',
    async (_event, query: string, level: number = 5, maxResults: number = 5) => {
      try {
        // First, search the web
        const searchEngine = getSearchEngine();
        const searchResponse = await searchEngine.search(query, maxResults);

        if (searchResponse.error || searchResponse.results.length === 0) {
          return {
            success: false,
            error: searchResponse.error || 'No results found',
            searchResults: [],
            conversionResults: [],
          };
        }

        // Send initial search results to renderer
        mainWindow.webContents.send('search:results', searchResponse);

        // Extract URLs from search results
        const urls = searchResponse.results.map((r: SearchResult) => r.url);

        // Convert URLs in background with progress updates
        const conversionResults = await browserViewPool.convertUrlsBatch(
          urls,
          level,
          3, // concurrency
          (completed: number, total: number, result: BackgroundConversionResult) => {
            // Send progress to renderer
            mainWindow.webContents.send('search:progress', {
              completed,
              total,
              result,
            });
          }
        );

        return {
          success: true,
          searchResults: searchResponse.results,
          conversionResults,
        };
      } catch (error) {
        console.error('[IPC] Search+Convert error:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Search and convert failed',
          searchResults: [],
          conversionResults: [],
        };
      }
    }
  );

  // =========================================================================
  // Session Management
  // =========================================================================

  ipcMain.handle('session:clear', async () => {
    await sessionManager.clearSession();
    return true;
  });

  ipcMain.handle('session:clearCookies', async (_event, url?: string) => {
    await sessionManager.clearCookies(sessionManager.getDefaultPartition(), url);
    return true;
  });

  ipcMain.handle('session:clearCache', async () => {
    await sessionManager.clearCache();
    return true;
  });

  ipcMain.handle('session:stats', async () => {
    return sessionManager.getSessionStats();
  });

  // =========================================================================
  // Settings
  // =========================================================================

  ipcMain.handle('settings:setHeaderHeight', (_event, height: number) => {
    browserViewPool.setHeaderHeight(height);
    return true;
  });

  ipcMain.handle('view:hide', (_event, tabId: string, hide: boolean) => {
    browserViewPool.hideView(tabId, hide);
    return true;
  });

  ipcMain.handle('view:hideAll', () => {
    browserViewPool.hideAllViews();
    return true;
  });

  ipcMain.handle('view:showActive', () => {
    browserViewPool.showActiveView();
    return true;
  });

  ipcMain.handle('settings:setUserAgent', (_event, userAgent: string) => {
    sessionManager.setUserAgent(userAgent);
    return true;
  });

  ipcMain.handle('settings:setBrowserBounds', (_event, bounds: BrowserBounds | null) => {
    browserViewPool.setCustomBounds(bounds);
    return true;
  });

  // =========================================================================
  // Chat / FRUX Integration
  // =========================================================================

  /**
   * Send a chat message to FRUX /smart endpoint
   * NEW FLOW: Search → SUR → FRUX with context
   * Or: Use existing context for follow-up questions
   *
   * 1. If useExistingContext is true, use provided sources
   * 2. Otherwise, search DuckDuckGo to get URLs
   * 3. Convert top URLs to SUR format
   * 4. Build context from SUR content
   * 5. Send to FRUX with context in the message
   * 6. Return both AI response and SUR sources
   */
  ipcMain.handle(
    'chat:send',
    async (
      _event,
      message: string,
      conversationId: string,
      options?: { useExistingContext?: boolean; existingSources?: CachedSURSource[] }
    ): Promise<{
      success: boolean;
      message?: string;
      sources?: CachedSURSource[];
      tokensSaved?: number;
      error?: string;
    }> => {
      try {
        console.log(`[IPC] Chat message: "${message.substring(0, 50)}..."`);
        console.log(`[IPC] Options: useExistingContext=${options?.useExistingContext}, existingSources=${options?.existingSources?.length || 0}`);

        let sources: CachedSURSource[] = [];
        let totalTokensSaved = 0;
        let contextForFrux = '';

        // NEWS SOURCE MAPPING - direct homepage URLs for common news sources
        const NEWS_SOURCES: Record<string, string> = {
          'repubblica': 'https://www.repubblica.it',
          'corriere': 'https://www.corriere.it',
          'ansa': 'https://www.ansa.it',
          'ilsole24ore': 'https://www.ilsole24ore.com',
          'sole24ore': 'https://www.ilsole24ore.com',
          'lastampa': 'https://www.lastampa.it',
          'stampa': 'https://www.lastampa.it',
          'ilfattoquotidiano': 'https://www.ilfattoquotidiano.it',
          'fatto': 'https://www.ilfattoquotidiano.it',
          'gazzetta': 'https://www.gazzetta.it',
          'skytg24': 'https://tg24.sky.it',
          'sky': 'https://tg24.sky.it',
          'rainews': 'https://www.rainews.it',
          'rai': 'https://www.rainews.it',
          'bbc': 'https://www.bbc.com/news',
          'cnn': 'https://www.cnn.com',
          'nytimes': 'https://www.nytimes.com',
          'guardian': 'https://www.theguardian.com',
        };

        // Detect if user is asking for news from a specific source
        const detectNewsSource = (msg: string): string | null => {
          const lowerMsg = msg.toLowerCase();
          // Pattern: "notizie [source]" or "news [source]" or "ultime [source]"
          const newsPatterns = ['notizie', 'news', 'ultime', 'headlines', 'titoli'];

          for (const pattern of newsPatterns) {
            if (lowerMsg.includes(pattern)) {
              // Check if any known source is mentioned
              for (const [key, url] of Object.entries(NEWS_SOURCES)) {
                if (lowerMsg.includes(key)) {
                  console.log(`[IPC] Detected news request for source: ${key} -> ${url}`);
                  return url;
                }
              }
            }
          }
          return null;
        };

        // DEEP DIVE DETECTION: Check if user wants to dive into a specific article
        // Keywords: "approfondisci", "dimmi di più", "leggi articolo", "notizia X", etc.
        const detectDeepDiveRequest = (msg: string, existingSources: CachedSURSource[]): { articleUrl: string; articleTitle: string } | null => {
          const lowerMsg = msg.toLowerCase();

          // Deep dive trigger keywords (Italian)
          const deepDiveKeywords = [
            'approfondisci', 'approfondire', 'approfondimento',
            'dimmi di più', 'dettagli su', 'leggi articolo', 'leggi la notizia',
            'maggiori info', 'più informazioni', 'espandi', 'naviga',
            'vai a', 'apri', 'scopri di più'
          ];

          // Check if message contains deep dive keywords
          const isDeepDive = deepDiveKeywords.some(kw => lowerMsg.includes(kw));
          if (!isDeepDive) return null;

          console.log('[IPC] Deep dive request detected');

          // Try to find which article the user is referring to
          // Method 1: By number ("notizia 3", "titolo 5", "prima", "seconda", etc.)
          const numberMatch = lowerMsg.match(/(?:notizia|titolo|articolo|numero|n\.?|#)\s*(\d+)/);
          const ordinalMatch = lowerMsg.match(/(?:prima|primo|1[°ª]|seconda|secondo|2[°ª]|terza|terzo|3[°ª]|quarta|quarto|4[°ª]|quinta|quinto|5[°ª])/);

          let targetIndex = -1;

          if (numberMatch) {
            targetIndex = parseInt(numberMatch[1], 10) - 1; // Convert to 0-indexed
          } else if (ordinalMatch) {
            const ordinalMap: Record<string, number> = {
              'prima': 0, 'primo': 0, '1°': 0, '1ª': 0,
              'seconda': 1, 'secondo': 1, '2°': 1, '2ª': 1,
              'terza': 2, 'terzo': 2, '3°': 2, '3ª': 2,
              'quarta': 3, 'quarto': 3, '4°': 3, '4ª': 3,
              'quinta': 4, 'quinto': 4, '5°': 4, '5ª': 4,
            };
            targetIndex = ordinalMap[ordinalMatch[0].toLowerCase()] ?? -1;
          }

          // Method 2: Try partial text match if no number found
          if (targetIndex === -1) {
            // Look through headlines for a match with part of the user's message
            for (const source of existingSources) {
              const headlines = (source as any).extractedHeadlines as Array<{ text: string; url?: string }> | undefined;
              if (!headlines) continue;

              for (let i = 0; i < headlines.length; i++) {
                const headline = headlines[i];
                const headlineLower = headline.text.toLowerCase();
                // Check if significant words from headline appear in user message
                const headlineWords = headlineLower.split(/\s+/).filter(w => w.length > 4);
                const matchingWords = headlineWords.filter(w => lowerMsg.includes(w));
                if (matchingWords.length >= 2) {
                  console.log(`[IPC] Deep dive: matched headline "${headline.text}" by keyword overlap`);
                  if (headline.url) {
                    return { articleUrl: headline.url, articleTitle: headline.text };
                  }
                }
              }
            }
          }

          // Find the article by index
          if (targetIndex >= 0) {
            for (const source of existingSources) {
              const headlines = (source as any).extractedHeadlines as Array<{ text: string; url?: string }> | undefined;
              if (!headlines) continue;

              if (targetIndex < headlines.length && headlines[targetIndex].url) {
                console.log(`[IPC] Deep dive: found article #${targetIndex + 1}: "${headlines[targetIndex].text}"`);
                return {
                  articleUrl: headlines[targetIndex].url!,
                  articleTitle: headlines[targetIndex].text
                };
              }
            }
          }

          console.log('[IPC] Deep dive: could not determine which article to dive into');
          return null;
        };

        // Check if we should use existing context (follow-up question)
        if (options?.useExistingContext && options?.existingSources && options.existingSources.length > 0) {

          // FIRST: Check for deep dive request (takes priority over simple follow-up)
          const deepDiveTarget = detectDeepDiveRequest(message, options.existingSources);

          if (deepDiveTarget) {
            // DEEP DIVE MODE: Capture the specific article
            console.log(`[IPC] DEEP DIVE MODE: Capturing article "${deepDiveTarget.articleTitle}"`);
            mainWindow.webContents.send('chat:status', {
              step: 'deep-dive',
              message: 'Approfondimento in corso...',
              detail: deepDiveTarget.articleUrl
            });

            try {
              // Deep capture the specific article
              const captureResult = await browserViewPool.deepCaptureURL(deepDiveTarget.articleUrl, 9, 3000);

              if (captureResult.success && captureResult.slim) {
                // Add the new article as a source
                const source = conversationContext.addSource(conversationId, deepDiveTarget.articleUrl, captureResult.slim);
                sources.push(source);

                const sur = captureResult.slim.sur;
                const title = sur.meta?.title || deepDiveTarget.articleTitle;
                const contentText = (sur.content as { text?: string })?.text || '';
                const sections = (sur.content as { sections?: Array<{ heading?: string; text?: string }> })?.sections || [];

                // Build rich context from the full article
                let articleContent = '';
                if (sections.length > 0) {
                  articleContent = sections.map(s => {
                    const heading = s.heading ? `**${s.heading}**\n` : '';
                    return heading + (s.text || '');
                  }).join('\n\n');
                } else if (contentText) {
                  articleContent = contentText;
                }

                contextForFrux = `ISTRUZIONI CRITICHE - APPROFONDIMENTO ARTICOLO:
L'utente ha chiesto di approfondire questa notizia specifica. Rispondi basandoti SOLO sul contenuto dell'articolo.

ARTICOLO COMPLETO:
Titolo: ${title}
URL: ${deepDiveTarget.articleUrl}

${articleContent.substring(0, 6000)}

---

DOMANDA UTENTE: "${message}"

Rispondi basandoti sul contenuto dell'articolo sopra. Se l'utente chiede un riassunto, riassumi i punti principali. Se chiede opinioni o analisi, spiega cosa dice l'articolo al riguardo: `;

                console.log('[IPC] Deep dive: article captured successfully');
              } else {
                throw new Error(captureResult.error || 'Cattura articolo fallita');
              }
            } catch (deepDiveError) {
              console.error('[IPC] Deep dive capture failed:', deepDiveError);
              // Fall back to explaining the problem
              contextForFrux = `Non sono riuscito a catturare l'articolo completo per l'approfondimento. L'URL era: ${deepDiveTarget.articleUrl}
Errore: ${deepDiveError instanceof Error ? deepDiveError.message : 'Unknown error'}

Rispondi all'utente spiegando che non hai potuto approfondire e suggerisci di riprovare: `;
            }
          } else {
          // MODE: Context-only (follow-up question about existing sources)
          console.log('[IPC] Using existing context for follow-up question');
          mainWindow.webContents.send('chat:status', { step: 'using-context', message: 'Using existing sources...' });

          sources = options.existingSources;

          // Build context from existing sources
          const surContents: string[] = [];
          for (let i = 0; i < sources.length; i++) {
            const source = sources[i];
            const sur = source.sur as { meta?: { title?: string }; summary?: { text?: string }; content?: { text?: string } };
            const title = sur?.meta?.title || source.title || 'Unknown';
            const summary = sur?.summary?.text || '';
            const content = sur?.content?.text || '';

            const contextEntry = `[Source ${i + 1}: ${title}]\nURL: ${source.url}\n${summary || content.substring(0, 500)}`;
            surContents.push(contextEntry);
          }

          if (surContents.length > 0) {
            contextForFrux = `Hai già queste fonti web nel contesto:\n\n${surContents.join('\n\n---\n\n')}\n\n---\n\nBasandoti su queste fonti, rispondi alla domanda dell'utente: `;
          }
          }
        } else {
          // MODE: New search (fresh question)

          // FIRST: Check if this is a direct news source request
          const directNewsUrl = detectNewsSource(message);

          let urls: string[] = [];
          let searchResponse: { error?: string; results: SearchResult[] } = { results: [] };

          if (directNewsUrl) {
            // DIRECT SOURCE MODE: User asked for news from a specific source
            // Go directly to the homepage instead of searching
            console.log(`[IPC] DIRECT SOURCE MODE: Capturing homepage ${directNewsUrl}`);
            mainWindow.webContents.send('chat:status', {
              step: 'direct-capture',
              message: `Cattura diretta della homepage...`,
              detail: directNewsUrl
            });

            urls = [directNewsUrl];
          } else {
            // SEARCH MODE: Normal search flow
            console.log('[IPC] Step 1: Searching the web...');
            mainWindow.webContents.send('chat:status', { step: 'searching', message: 'Searching the web...' });

            const searchEngine = getSearchEngine();
            searchResponse = await searchEngine.search(message, 5); // Get top 5 results

            if (!searchResponse.error && searchResponse.results.length > 0) {
              urls = searchResponse.results.map((r: SearchResult) => r.url);
            }
          }

          if (urls.length > 0) {
            const isDirectMode = !!directNewsUrl;
            console.log(`[IPC] Found ${urls.length} URLs (${isDirectMode ? 'DIRECT SOURCE' : 'from search'})`);

            // Send progress to renderer
            mainWindow.webContents.send('chat:converting', {
              urls,
              total: urls.length,
            });

            // STEP 2: Convert URLs to SUR
            console.log('[IPC] Step 2: Converting URLs to SUR...');
            mainWindow.webContents.send('chat:status', { step: 'converting', message: 'Converting pages to SUR...' });

            const surContents: string[] = [];

            for (let i = 0; i < urls.length; i++) {
              try {
                // Use DEEP CAPTURE: load in hidden BrowserView, wait for JS, capture rendered DOM
                // This is slower but captures actual dynamic content (news, etc.)
                mainWindow.webContents.send('chat:status', {
                  step: 'converting',
                  message: `Deep capture ${i + 1}/${urls.length}...`,
                  detail: urls[i]
                });

                // Deep capture with JS execution
                // Direct mode (news homepages) gets longer wait time since they're heavier
                // Use level 9 to get MEDIA_DESC (headlines are in media_meta.description!)
                const jsWaitTime = isDirectMode ? 4000 : 2000;
                const captureResult = await browserViewPool.deepCaptureURL(urls[i], 9, jsWaitTime);

                if (!captureResult.success || !captureResult.slim) {
                  console.warn(`[IPC] Deep capture failed for ${urls[i]}: ${captureResult.error}`);
                  // Still add search snippet as fallback (only if we came from search, not direct mode)
                  const searchResult = searchResponse.results?.[i];
                  if (searchResult) {
                    surContents.push(`[FONTE ${i + 1}: ${searchResult.title}]\nURL: ${urls[i]}\n${searchResult.snippet || ''}`);
                  } else if (isDirectMode) {
                    // Direct mode fallback: just note the URL
                    surContents.push(`[FONTE ${i + 1}: Homepage]\nURL: ${urls[i]}\n(Cattura fallita: ${captureResult.error})`);
                  }
                  continue;
                }

                const result = captureResult.slim;
                const source = conversationContext.addSource(conversationId, urls[i], result);
                sources.push(source);

                // Estimate tokens saved (roughly 4 chars per token)
                const saved = Math.round((source.originalBytes - source.surBytes) / 4);
                totalTokensSaved += saved;

                // Extract content for FRUX context - include more content for AI
                const sur = result.sur;
                const title = sur.meta?.title || captureResult.title || 'Unknown';
                const summary = (sur.summary as { text?: string })?.text || '';
                const contentText = (sur.content as { text?: string })?.text || '';
                const sections = (sur.content as { sections?: Array<{ heading?: string; text?: string }> })?.sections || [];

                // MULTI-SOURCE HEADLINE EXTRACTION
                // Headlines can be in different places: links, media_meta, index.units, sections
                const allHeadlines: Array<{ text: string; url?: string; source: string }> = [];

                // Helper: check if string looks like garbage (filenames, short text, etc.)
                const isGarbage = (s: string): boolean => {
                  if (!s || s.length < 20) return true;
                  // ALL CAPS with hyphens = image filename
                  if (s === s.toUpperCase() && s.includes('-') && !s.includes(' ')) return true;
                  // Contains typical garbage patterns
                  if (/cover\(|^\d+x\d+$|^-$|^Image |logo|\.jpg|\.png|\.gif/i.test(s)) return true;
                  // Too short for a real headline
                  if (s.split(' ').length < 4) return true;
                  return false;
                };

                // Dedupe helper
                const seenTexts = new Set<string>();
                const addHeadline = (text: string, url: string | undefined, source: string) => {
                  const normalized = text.toLowerCase().trim();
                  if (!isGarbage(text) && !seenTexts.has(normalized)) {
                    seenTexts.add(normalized);
                    allHeadlines.push({ text: text.trim(), url, source });
                  }
                };

                // SOURCE 1: Links with meaningful text (often the main article headlines!)
                const links = (sur as any).links as Array<{ text?: string; href?: string }> | undefined;
                if (links) {
                  for (const link of links) {
                    if (link.text && link.text.length > 30 && link.href) {
                      addHeadline(link.text, link.href, 'links');
                    }
                  }
                }

                // SOURCE 2: Media meta descriptions (image captions, often news headlines)
                const mediaMeta = sur.media_meta as Record<string, { description?: string; alt?: string; url?: string }> | undefined;
                if (mediaMeta) {
                  for (const [_key, meta] of Object.entries(mediaMeta)) {
                    const desc = meta.description || meta.alt || '';
                    if (desc) {
                      addHeadline(desc, meta.url, 'media_meta');
                    }
                  }
                }

                // SOURCE 3: Content sections (structured content with headings)
                if (sections.length > 0) {
                  for (const section of sections) {
                    if (section.heading) {
                      addHeadline(section.heading, undefined, 'sections');
                    }
                    // Also check first sentence of section text as potential headline
                    if (section.text) {
                      const firstSentence = section.text.split(/[.!?]/)[0];
                      if (firstSentence && firstSentence.length > 30 && firstSentence.length < 200) {
                        addHeadline(firstSentence, undefined, 'sections-text');
                      }
                    }
                  }
                }

                // SOURCE 4: Index units (navigation/section labels)
                const indexUnits = (sur.index as { units?: Array<{ label?: string; kind?: string; href?: string }> })?.units || [];
                for (const unit of indexUnits) {
                  if (unit.label && unit.label.length > 20) {
                    addHeadline(unit.label, unit.href, 'index');
                  }
                }

                console.log(`[IPC] Extracted ${allHeadlines.length} unique headlines from multiple sources`);
                console.log(`[IPC]   - from links: ${allHeadlines.filter(h => h.source === 'links').length}`);
                console.log(`[IPC]   - from media_meta: ${allHeadlines.filter(h => h.source === 'media_meta').length}`);
                console.log(`[IPC]   - from sections: ${allHeadlines.filter(h => h.source.startsWith('sections')).length}`);

                // Use allHeadlines instead of separate arrays
                const mediaDescriptions = allHeadlines.map(h => ({ text: h.text, url: h.url }));
                const sectionLabels: string[] = []; // Moved to allHeadlines

                // Build a rich context entry with actual content from rendered DOM
                let contextEntry = `[FONTE ${i + 1}: ${title}]\nURL: ${urls[i]}\n`;
                if (summary) {
                  contextEntry += `Riassunto: ${summary}\n`;
                }

                // Priority 1: Media descriptions (where news headlines actually are!)
                if (mediaDescriptions.length > 0) {
                  console.log(`[IPC] Found ${mediaDescriptions.length} headlines in media_meta for ${urls[i]}`);
                  contextEntry += `TITOLI/NOTIZIE:\n`;
                  // Take up to 30 headlines, include URL if available
                  const headlines = mediaDescriptions.slice(0, 30).map((d, idx) => {
                    const urlSuffix = d.url ? ` [Link: ${d.url}]` : '';
                    return `${idx + 1}. ${d.text}${urlSuffix}`;
                  }).join('\n');
                  contextEntry += headlines;

                  // Store extracted headlines in the source for Agent View display
                  (source as any).extractedHeadlines = mediaDescriptions.slice(0, 30);
                }
                // Priority 2: Section labels
                else if (sectionLabels.length > 0) {
                  console.log(`[IPC] Found ${sectionLabels.length} section labels for ${urls[i]}`);
                  contextEntry += `SEZIONI:\n${sectionLabels.join('\n')}`;
                }
                // Priority 3: Content sections
                else if (sections.length > 0) {
                  const sectionTexts = sections.slice(0, 8).map(s => {
                    const heading = s.heading ? `**${s.heading}**: ` : '';
                    return heading + (s.text || '').substring(0, 400);
                  }).join('\n');
                  contextEntry += `Contenuto:\n${sectionTexts}`;
                }
                // Priority 4: Content text
                else if (contentText) {
                  contextEntry += `Contenuto: ${contentText.substring(0, 2000)}`;
                }

                surContents.push(contextEntry);

                // Send progress
                mainWindow.webContents.send('chat:progress', {
                  completed: i + 1,
                  total: urls.length,
                  source,
                });
              } catch (convError) {
                console.warn(`[IPC] Failed to convert ${urls[i]}:`, convError);
                // Still add the search result info even if conversion fails
                const searchResult = searchResponse.results?.[i];
                if (searchResult) {
                  surContents.push(`[FONTE ${i + 1}: ${searchResult.title}]\nURL: ${urls[i]}\n${searchResult.snippet || ''}`);
                } else if (isDirectMode) {
                  surContents.push(`[FONTE ${i + 1}: Homepage]\nURL: ${urls[i]}\n(Errore: ${convError instanceof Error ? convError.message : 'Unknown'})`);
                }
              }
            }

            // Track tokens saved
            if (totalTokensSaved > 0) {
              conversationContext.addTokensSaved(conversationId, totalTokensSaved);
            }

            // STEP 3: Build context for FRUX with explicit instructions
            mainWindow.webContents.send('chat:status', {
              step: 'analyzing',
              message: 'Analizzo contenuti estratti...'
            });

            if (surContents.length > 0) {
              // DEBUG: Log what we're actually sending to FRUX
              console.log('[IPC] ========== DEBUG: SUR CONTENTS BEING SENT TO FRUX ==========');
              surContents.forEach((content, idx) => {
                console.log(`[IPC] --- SOURCE ${idx + 1} ---`);
                console.log(content.substring(0, 500) + '...');
              });
              console.log('[IPC] ========== END DEBUG ==========');

              contextForFrux = `ISTRUZIONI CRITICHE - LEGGI ATTENTAMENTE:
1. Devi rispondere SOLO usando le informazioni nelle FONTI qui sotto
2. NON inventare, NON allucinare, NON aggiungere informazioni non presenti nelle fonti
3. Se le fonti contengono titoli di notizie, ELENCA QUEI TITOLI ESATTI
4. Se non trovi informazioni specifiche nelle fonti, dì "Non ho trovato informazioni specifiche nelle fonti"
5. MAI rispondere con frasi generiche tipo "discussione sulla riforma" o "incidente a Milano" se non sono nelle fonti

FONTI WEB CATTURATE (DOM renderizzato con JavaScript):

${surContents.join('\n\n---\n\n')}

---

DOMANDA UTENTE: "${message}"

Ora rispondi usando SOLO ed ESCLUSIVAMENTE i dati delle fonti sopra. Cita i titoli esatti delle notizie se presenti: `;
            }
          } else {
            console.log('[IPC] No search results found, proceeding without context');
          }
        }

        // Track message
        conversationContext.incrementMessageCount(conversationId);

        // STEP 4: Send to FRUX with context
        console.log('[IPC] Step 4: Sending to FRUX with context...');
        mainWindow.webContents.send('chat:status', { step: 'generating', message: 'Generating response...' });

        const messageWithContext = contextForFrux ? `${contextForFrux}${message}` : message;

        const response = await fruxClient.sendMessage(messageWithContext, {
          language: 'it',
          preferLocal: true,
        });

        if (!response.success) {
          throw new Error(response.error || 'FRUX request failed');
        }

        mainWindow.webContents.send('chat:status', { step: 'done', message: 'Done' });

        return {
          success: true,
          message: response.result.message,
          sources,
          tokensSaved: totalTokensSaved,
        };
      } catch (error) {
        console.error('[IPC] Chat send error:', error);
        mainWindow.webContents.send('chat:status', { step: 'error', message: 'Error' });
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Chat failed',
        };
      }
    }
  );

  /**
   * Check FRUX API health
   */
  ipcMain.handle('chat:health', async () => {
    return fruxClient.checkHealth();
  });

  /**
   * Set FRUX API key - validates and returns true if valid
   */
  ipcMain.handle('chat:setApiKey', async (_event, apiKey: string) => {
    try {
      fruxClient.setApiKey(apiKey);
      // Validate by checking health
      const health = await fruxClient.checkHealth();
      if (health.online) {
        console.log('[IPC] API key set successfully');
        return true;
      } else {
        console.log('[IPC] API key invalid or service unavailable');
        return false;
      }
    } catch (error) {
      console.error('[IPC] Error setting API key:', error);
      return false;
    }
  });

  /**
   * Check if API key is configured
   */
  ipcMain.handle('chat:hasApiKey', async () => {
    return fruxClient.hasApiKey();
  });

  /**
   * Get SUR sources for a conversation
   */
  ipcMain.handle('sur:getSources', (_event, conversationId: string) => {
    return conversationContext.getSources(conversationId);
  });

  /**
   * Get conversation statistics
   */
  ipcMain.handle('sur:getStats', (_event, conversationId: string) => {
    return conversationContext.getStats(conversationId);
  });

  /**
   * Clear conversation context
   */
  ipcMain.handle('sur:clearContext', (_event, conversationId: string) => {
    return conversationContext.clearConversation(conversationId);
  });

  /**
   * Convert a single URL to SUR and add to context
   */
  ipcMain.handle(
    'sur:convertAndAdd',
    async (_event, conversationId: string, url: string, level: number = 5) => {
      try {
        const result = await slimClient.convertURL(url, level);
        const source = conversationContext.addSource(conversationId, url, result);
        return { success: true, source };
      } catch (error) {
        console.error('[IPC] Convert and add error:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Conversion failed',
        };
      }
    }
  );

  // =========================================================================
  // Forward events from BrowserViewPool to renderer
  // =========================================================================

  browserViewPool.on('tab-created', (tab: TabInfo) => {
    mainWindow.webContents.send('tab:created', tab);
  });

  browserViewPool.on('tab-updated', (tab: TabInfo) => {
    mainWindow.webContents.send('tab:updated', tab);
  });

  browserViewPool.on('tab-closed', (tabId: string) => {
    mainWindow.webContents.send('tab:closed', tabId);
  });

  browserViewPool.on('tab-navigation', (tabId: string, url: string) => {
    mainWindow.webContents.send('tab:navigation', tabId, url);
  });

  browserViewPool.on('tab-loading', (tabId: string, isLoading: boolean) => {
    mainWindow.webContents.send('tab:loading', tabId, isLoading);
  });

  browserViewPool.on('tab-title', (tabId: string, title: string) => {
    mainWindow.webContents.send('tab:title', tabId, title);
  });

  browserViewPool.on('tab-favicon', (tabId: string, favicon: string) => {
    mainWindow.webContents.send('tab:favicon', tabId, favicon);
  });

  // Forward DOM captured event (automatic capture on page load)
  browserViewPool.on('dom-captured', (result: CapturedDOMResult) => {
    mainWindow.webContents.send('dom:captured', result);
  });

  // =========================================================================
  // DOM Capture (Live Page to SUR)
  // =========================================================================

  /**
   * Manually trigger DOM capture for a tab
   * Captures the rendered DOM (after JS execution) and converts to SUR
   */
  ipcMain.handle('dom:capture', async (_event, tabId: string, level: number = 5) => {
    const result = await browserViewPool.captureRenderedDOM(tabId, level);
    return result;
  });

  /**
   * Capture DOM of the active tab
   */
  ipcMain.handle('dom:captureActive', async (_event, level: number = 5) => {
    const activeTabId = browserViewPool.getActiveTabId();
    if (!activeTabId) {
      return {
        tabId: '',
        url: '',
        title: '',
        success: false,
        error: 'No active tab',
      };
    }
    const result = await browserViewPool.captureRenderedDOM(activeTabId, level);
    return result;
  });

  /**
   * Enable/disable automatic DOM capture on page load
   */
  ipcMain.handle('dom:setAutoCapture', (_event, enabled: boolean) => {
    browserViewPool.setAutoCaptureEnabled(enabled);
    return enabled;
  });

  /**
   * Set the SUR level for auto-capture
   */
  ipcMain.handle('dom:setAutoCaptureLevel', (_event, level: number) => {
    browserViewPool.setAutoCaptureLevel(level);
    return level;
  });

  /**
   * Check if auto-capture is enabled
   */
  ipcMain.handle('dom:isAutoCaptureEnabled', () => {
    return browserViewPool.isAutoCaptureEnabled();
  });

  console.log('[IPC] Handlers registered');
}

/**
 * Cleanup IPC handlers on app quit
 */
export function cleanupIPCHandlers(): void {
  browserViewPool.destroy();
  sessionManager.destroy();
  conversationContext.destroy();
  console.log('[IPC] Handlers cleaned up');
}
