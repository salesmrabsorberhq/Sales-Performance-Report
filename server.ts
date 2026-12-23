import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function buildGoogleSheetsCsvUrl(rawUrl: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') {
    return null;
  }

  if (parsed.hostname === 'docs.google.com') {
    // Handle standard edit/view links: /spreadsheets/d/<ID>/edit#gid=0
    const match = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (match) {
      const sheetId = match[1];
      // Extract gid from query param or hash fragment
      let gid = parsed.searchParams.get('gid') || '';
      if (!gid && parsed.hash) {
        const gidMatch = parsed.hash.match(/gid=(\d+)/);
        if (gidMatch) {
          gid = gidMatch[1];
        }
      }
      // Check if it's already a published CSV link (/d/e/.../pub?output=csv)
      if (parsed.pathname.includes('/spreadsheets/d/e/')) {
        parsed.searchParams.set('output', 'csv');
        return parsed.toString();
      }
      const exportUrl = new URL(`https://docs.google.com/spreadsheets/d/${sheetId}/export`);
      exportUrl.searchParams.set('format', 'csv');
      if (gid) {
        exportUrl.searchParams.set('gid', gid);
      }
      return exportUrl.toString();
    }

    // Handle /spreadsheets/d/e/<PUB_ID>/pubhtml or /pub
    if (parsed.pathname.includes('/spreadsheets/d/e/')) {
      const pubUrl = new URL(parsed.toString());
      pubUrl.pathname = pubUrl.pathname.replace(/\/pubhtml$/, '/pub');
      pubUrl.searchParams.set('output', 'csv');
      return pubUrl.toString();
    }
  }

  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/fetch-sheet', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const csvUrl = buildGoogleSheetsCsvUrl(rawUrl);

    if (!csvUrl) {
      return res.status(400).json({
        error: 'Please enter a valid HTTPS Google Sheets URL (e.g. https://docs.google.com/spreadsheets/d/...).',
      });
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const response = await fetch(csvUrl, {
        signal: controller.signal,
        headers: {
          Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.8',
        },
        redirect: 'follow',
      });
      clearTimeout(timeout);

      if (!response.ok) {
        return res.status(response.status === 401 || response.status === 403 ? 403 : 502).json({
          error:
            response.status === 401 || response.status === 403
              ? 'This Google Sheet is private. Set sharing to "Anyone with the link can view" or copy-paste / upload the CSV/XLSX directly.'
              : `Unable to fetch sheet (HTTP ${response.status}). Make sure the link is shared publicly or upload the file instead.`,
        });
      }

      const contentType = response.headers.get('content-type') || '';
      const text = await response.text();

      if (contentType.includes('text/html') || text.trim().startsWith('<!DOCTYPE html') || text.trim().startsWith('<html')) {
        return res.status(403).json({
          error:
            'Google returned a sign-in or HTML page instead of CSV data. Set the sheet sharing to "Anyone with the link (Viewer)" or copy-paste / upload your Excel/CSV file.',
        });
      }

      if (!text.trim()) {
        return res.status(422).json({ error: 'The fetched sheet appears to be empty.' });
      }

      return res.json({ csv: text, sourceUrl: csvUrl });
    } catch (error) {
      const message = error instanceof Error && error.name === 'AbortError'
        ? 'Timed out while fetching the Google Sheet.'
        : 'Network error while fetching the Google Sheet.';
      return res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Mr. Absorber Sales Dashboard running at http://localhost:${port}`);
  });
}

startServer();
