import express from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Block private, loopback, link-local, and multicast IPs to prevent SSRF
function isBlockedIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '');
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // cloud metadata & link-local
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast/reserved
    return false;
  }
  if (net.isIPv6(clean)) {
    const lower = clean.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('ff')) {
      return true;
    }
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Unsupported protocol');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials not allowed');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Blocked host');
  }
  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) throw new Error('Blocked IP');
    return parsed;
  }
  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) throw new Error('Host not found');
  for (const r of records) {
    if (isBlockedIp(r.address)) throw new Error('Blocked IP');
  }
  return parsed;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();
}

function extractMeta(html: string, keys: string[]): string {
  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of metaTags) {
    const prop = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    if (!prop || !keys.includes(prop)) continue;
    const content = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i)?.[1];
    if (content && content.trim()) return decodeHtmlEntities(content);
  }
  return '';
}

function extractTitle(html: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? decodeHtmlEntities(m[1].replace(/\s+/g, ' ')) : '';
}

async function fetchSafeHtml(startUrl: string): Promise<{ html: string; finalUrl: URL }> {
  let current = await assertSafePublicUrl(startUrl);
  for (let hop = 0; hop < 4; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch(current.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'SheetToTaskLinkPreview/1.0 (+https://github.com/PankajKukreti/SheetToTask)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) throw new Error('Empty redirect');
        const nextUrl = new URL(loc, current).toString();
        current = await assertSafePublicUrl(nextUrl);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const ctype = (res.headers.get('content-type') || '').toLowerCase();
      if (!ctype.includes('text/html') && !ctype.includes('application/xhtml+xml')) {
        return { html: '', finalUrl: current };
      }
      // Read at most 350 KB of HTML (head + meta tags live at the top)
      const reader = res.body?.getReader();
      if (!reader) return { html: '', finalUrl: current };
      const chunks: Uint8Array[] = [];
      let total = 0;
      const limit = 350 * 1024;
      while (total < limit) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        chunks.push(value);
        total += value.byteLength;
        if (total >= limit) {
          await reader.cancel().catch(() => {});
          break;
        }
      }
      const html = new TextDecoder('utf-8', { fatal: false }).decode(Buffer.concat(chunks));
      return { html, finalUrl: current };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Too many redirects');
}

async function startServer() {
  const app = express();

  app.get('/api/link-preview', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).json({ error: 'Missing or invalid url' });
      return;
    }
    try {
      const { html, finalUrl } = await fetchSafeHtml(rawUrl);
      const site =
        extractMeta(html, ['og:site_name']) ||
        finalUrl.hostname.replace(/^www\./i, '');
      const title =
        extractMeta(html, ['og:title', 'twitter:title']) ||
        extractTitle(html);
      const rawImage = extractMeta(html, ['og:image', 'og:image:secure_url', 'twitter:image', 'twitter:image:src']);
      let image = '';
      if (rawImage) {
        try {
          const resolved = new URL(rawImage, finalUrl);
          if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
            image = resolved.toString();
          }
        } catch {
          image = '';
        }
      }
      res.json({
        title: title.slice(0, 180) || undefined,
        image: image || undefined,
        site: site.slice(0, 80) || undefined,
      });
    } catch {
      res.status(200).json({});
    }
  });

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SheetToTask running on http://localhost:${PORT}`);
  });
}

startServer();
