import * as dns from 'dns';
import * as net from 'net';
import { Readability } from '@mozilla/readability';
import TurndownService from 'turndown';

// Prevent TypeScript commonjs from rewriting import() into require(), since linkedom/css-select is ESM in Electron 33.
const importEsm = new Function('specifier', 'return import(specifier)') as <T = any>(
  specifier: string
) => Promise<T>;

async function parseHtmlDoc(html: string): Promise<Document> {
  const { parseHTML } = await importEsm<typeof import('linkedom')>('linkedom');
  return parseHTML(html).document as unknown as Document;
}

export interface WebSearchResult {
  index: number;
  title: string;
  url: string;
  domain: string;
  snippet: string;
}

export interface WebSearchSettings {
  webSearchProvider?: 'duckduckgo' | 'searxng' | 'brave' | 'tavily';
  searxngUrl?: string;
  braveApiKey?: string;
  tavilyApiKey?: string;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(lower.slice(7));
    }
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
      return true;
    }
    return false;
  }
  return true;
}

export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Blocked protocol "${parsed.protocol}". Only http/https allowed.`);
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error(`Blocked private/local hostname: ${host}`);
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error(`Blocked private/reserved IP address: ${host}`);
    }
    return parsed;
  }

  const records = await dns.promises.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error(`DNS lookup returned no records for ${host}`);
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error(`Blocked hostname ${host} resolving to private/reserved IP ${rec.address}`);
    }
  }
  return parsed;
}

function getDomain(urlStr: string): string {
  try {
    return new URL(urlStr).hostname.replace(/^www\./, '');
  } catch {
    return urlStr;
  }
}

export class WebTools {
  private turndown = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
  });

  async webSearch(
    query: string,
    maxResults = 5,
    settings: WebSearchSettings = {}
  ): Promise<{ results: WebSearchResult[]; formattedText: string }> {
    const cleanQuery = (query || '').trim();
    if (!cleanQuery) throw new Error('Search query cannot be empty');
    const limit = Math.max(1, Math.min(10, Number(maxResults) || 5));

    const provider = settings.webSearchProvider || 'duckduckgo';
    let results: WebSearchResult[] = [];

    if (provider === 'searxng' && settings.searxngUrl) {
      results = await this.searchSearxng(cleanQuery, limit, settings.searxngUrl);
    } else if (provider === 'brave' && settings.braveApiKey) {
      results = await this.searchBrave(cleanQuery, limit, settings.braveApiKey);
    } else if (provider === 'tavily' && settings.tavilyApiKey) {
      results = await this.searchTavily(cleanQuery, limit, settings.tavilyApiKey);
    } else {
      results = await this.searchDuckDuckGo(cleanQuery, limit);
    }

    const formattedText =
      results.length === 0
        ? `No web results found for "${cleanQuery}".`
        : results
            .map(
              (r) =>
                `[${r.index}] ${r.title}\nURL: ${r.url}\nDomain: ${r.domain}\nSnippet: ${r.snippet}`
            )
            .join('\n\n');

    return { results, formattedText };
  }

  private async searchSearxng(query: string, limit: number, baseUrl: string): Promise<WebSearchResult[]> {
    const u = new URL('/search', baseUrl);
    u.searchParams.set('q', query);
    u.searchParams.set('format', 'json');
    const res = await fetch(u.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error(`SearXNG error (${res.status})`);
    const json: any = await res.json();
    const items: any[] = Array.isArray(json.results) ? json.results.slice(0, limit) : [];
    return items.map((item, i) => ({
      index: i + 1,
      title: String(item.title || item.url || 'Result'),
      url: String(item.url || ''),
      domain: getDomain(String(item.url || '')),
      snippet: String(item.content || '').slice(0, 320),
    }));
  }

  private async searchBrave(query: string, limit: number, apiKey: string): Promise<WebSearchResult[]> {
    const u = new URL('https://api.search.brave.com/res/v1/web/search');
    u.searchParams.set('q', query);
    u.searchParams.set('count', String(limit));
    const res = await fetch(u.toString(), {
      headers: {
        Accept: 'application/json',
        'X-Subscription-Token': apiKey,
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error(`Brave Search error (${res.status})`);
    const json: any = await res.json();
    const items: any[] = Array.isArray(json?.web?.results) ? json.web.results.slice(0, limit) : [];
    return items.map((item, i) => ({
      index: i + 1,
      title: String(item.title || item.url || 'Result'),
      url: String(item.url || ''),
      domain: getDomain(String(item.url || '')),
      snippet: String(item.description || '').slice(0, 320),
    }));
  }

  private async searchTavily(query: string, limit: number, apiKey: string): Promise<WebSearchResult[]> {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        max_results: limit,
        include_answer: false,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Tavily error (${res.status})`);
    const json: any = await res.json();
    const items: any[] = Array.isArray(json?.results) ? json.results.slice(0, limit) : [];
    return items.map((item, i) => ({
      index: i + 1,
      title: String(item.title || item.url || 'Result'),
      url: String(item.url || ''),
      domain: getDomain(String(item.url || '')),
      snippet: String(item.content || '').slice(0, 320),
    }));
  }

  private async searchDuckDuckGo(query: string, limit: number): Promise<WebSearchResult[]> {
    const u = new URL('https://html.duckduckgo.com/html/');
    u.searchParams.set('q', query);
    const res = await fetch(u.toString(), {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error(`DuckDuckGo search error (${res.status})`);
    const html = await res.text();
    const document = await parseHtmlDoc(html);
    const nodes = Array.from(document.querySelectorAll('.result'));
    const out: WebSearchResult[] = [];

    for (const node of nodes) {
      if (out.length >= limit) break;
      const linkEl = node.querySelector('a.result__a');
      if (!linkEl) continue;
      let href = linkEl.getAttribute('href') || '';
      if (href.includes('uddg=')) {
        try {
          const parsed = new URL(href.startsWith('http') ? href : `https://duckduckgo.com${href}`);
          const uddg = parsed.searchParams.get('uddg');
          if (uddg) href = uddg;
        } catch {}
      }
      if (!href.startsWith('http')) continue;
      const title = (linkEl.textContent || '').trim();
      const snippetEl = node.querySelector('.result__snippet');
      const snippet = (snippetEl?.textContent || '').trim();
      out.push({
        index: out.length + 1,
        title: title || href,
        url: href,
        domain: getDomain(href),
        snippet: snippet.slice(0, 320),
      });
    }
    return out;
  }

  async webFetch(
    rawUrl: string,
    extract: 'markdown' | 'text' = 'markdown'
  ): Promise<{ title: string; url: string; domain: string; content: string; wrappedOutput: string }> {
    let currentUrl = await assertSafePublicUrl(rawUrl);
    let response: Response | null = null;

    for (let hop = 0; hop <= 3; hop++) {
      const res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': 'OpenGravity/1.1 (+https://github.com/mmonzera/OpenGravity)',
          Accept: 'text/html,application/xhtml+xml,text/plain,application/json;q=0.9,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(15000),
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) throw new Error(`Redirect (${res.status}) missing Location header`);
        const nextUrl = new URL(location, currentUrl);
        currentUrl = await assertSafePublicUrl(nextUrl.toString());
        continue;
      }

      response = res;
      break;
    }

    if (!response) {
      throw new Error('Too many redirects while fetching URL');
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} fetching ${currentUrl.toString()}`);
    }

    const rawBody = await this.readLimitedText(response, 2 * 1024 * 1024);
    const contentType = (response.headers.get('content-type') || '').toLowerCase();

    let title = currentUrl.hostname;
    let bodyText = rawBody;

    if (contentType.includes('html') || rawBody.trim().startsWith('<')) {
      try {
        const document = await parseHtmlDoc(rawBody);
        const reader = new Readability(document as any);
        const article = reader.parse();
        if (article && article.content) {
          title = article.title || document.title || currentUrl.hostname;
          if (extract === 'text') {
            bodyText = (article.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
          } else {
            bodyText = this.turndown.turndown(article.content).trim();
          }
        } else {
          title = document.title || currentUrl.hostname;
          bodyText = (document.body?.textContent || rawBody).replace(/\s+/g, ' ').trim();
        }
      } catch {
        // fallback to raw text
      }
    }

    const truncated = bodyText.length > 20000 ? bodyText.slice(0, 20000) + '\n...[truncated]' : bodyText;
    const escapedUrl = currentUrl.toString().replace(/"/g, '&quot;');
    const escapedTitle = title.replace(/"/g, '&quot;');
    const wrappedOutput = `<untrusted_web_content url="${escapedUrl}" title="${escapedTitle}">\n${truncated}\n</untrusted_web_content>`;

    return {
      title,
      url: currentUrl.toString(),
      domain: getDomain(currentUrl.toString()),
      content: truncated,
      wrappedOutput,
    };
  }

  private async readLimitedText(res: Response, maxBytes: number): Promise<string> {
    const reader = res.body?.getReader();
    if (!reader) return (await res.text()).slice(0, maxBytes);
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          chunks.push(value.subarray(0, Math.max(0, value.byteLength - (total - maxBytes))));
          try { await reader.cancel(); } catch {}
          break;
        }
        chunks.push(value);
      }
    }
    const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
    return merged.toString('utf-8');
  }
}
