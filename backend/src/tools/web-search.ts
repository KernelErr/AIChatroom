import * as cheerio from 'cheerio';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import type { SearchResult, ToolResult } from './types.js';

export async function webSearch(searchQuery: string, maxResults: number = 3): Promise<ToolResult> {
  try {
    // Step 1: Search via SearXNG JSON API
    const searchUrl = `${config.searxngUrl}/search?q=${encodeURIComponent(searchQuery)}&format=json&engines=google,bing,duckduckgo`;

    const searchResponse = await fetch(searchUrl);
    if (!searchResponse.ok) {
      throw new Error(`SearXNG returned ${searchResponse.status}: ${await searchResponse.text()}`);
    }

    const searchData = await searchResponse.json() as any;
    const results: SearchResult[] = (searchData.results || [])
      .slice(0, maxResults)
      .map((r: any) => ({
        title: r.title || '',
        url: r.url || '',
        snippet: r.content || '',
      }));

    // Step 2: Fetch full content for each result
    const enrichedResults = await Promise.all(
      results.map(async (result) => {
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 8000);

          const response = await fetch(result.url, {
            signal: controller.signal,
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; AIChatroom/1.0)',
            },
          });
          clearTimeout(timeout);

          if (!response.ok) return result;

          const html = await response.text();
          const $ = cheerio.load(html);

          // Remove noise
          $('script, style, nav, footer, header, aside, .ad, .advertisement').remove();

          // Extract main content
          const mainContent = $('article, main, [role="main"]').text()
            || $('body').text();

          result.content = mainContent
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 3000);

          return result;
        } catch (err) {
          logger.debug({ url: result.url, err }, 'Failed to fetch page content');
          return result;
        }
      })
    );

    return {
      success: true,
      data: enrichedResults,
    };
  } catch (error: any) {
    logger.error(error, 'Web search failed');
    return {
      success: false,
      data: [],
      error: error.message,
    };
  }
}
