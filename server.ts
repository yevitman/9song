import express from 'express';
import path from 'path';
import fs from 'fs';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';

const app = express();
const PORT = 3000;

const STORAGE_DIR = path.join(process.cwd(), 'storage');
const SHEETS_DIR = path.join(STORAGE_DIR, 'sheets');
const MIDIS_DIR = path.join(STORAGE_DIR, 'midis');
const HYMNS_FILE = path.join(STORAGE_DIR, 'hymns.json');
const SHARED_SELECTION_FILE = path.join(STORAGE_DIR, 'shared_selection.json');

// Ensure storage directories exist
if (!fs.existsSync(SHEETS_DIR)) {
  fs.mkdirSync(SHEETS_DIR, { recursive: true });
}
if (!fs.existsSync(MIDIS_DIR)) {
  fs.mkdirSync(MIDIS_DIR, { recursive: true });
}

// Body parsers
app.use(express.json({ limit: '120mb' }));
app.use(
  express.raw({
    type: ['application/zip', 'application/octet-stream', 'application/x-zip-compressed'],
    limit: '150mb',
  })
);

// Helper to get padded chapter filename
function getChapterFilename(chapter: number, ext = 'gif'): string {
  const padded = String(chapter).padStart(3, '0');
  return `${padded}.${ext}`;
}

// Helper to find existing sheet file for a chapter
function findSheetFile(chapter: number): { filepath: string; mime: string } | null {
  const padded = String(chapter).padStart(3, '0');
  const candidates = [
    { file: `${padded}.gif`, mime: 'image/gif' },
    { file: `${chapter}.gif`, mime: 'image/gif' },
    { file: `${padded}.png`, mime: 'image/png' },
    { file: `${chapter}.png`, mime: 'image/png' },
    { file: `${padded}.jpg`, mime: 'image/jpeg' },
    { file: `${chapter}.jpg`, mime: 'image/jpeg' },
    { file: `${padded}.jpeg`, mime: 'image/jpeg' },
  ];

  for (const c of candidates) {
    const p = path.join(SHEETS_DIR, c.file);
    if (fs.existsSync(p)) {
      return { filepath: p, mime: c.mime };
    }
  }
  return null;
}

// ================= API ROUTES =================

// 1. Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// 2. Get list of chapters with registered sheets
app.get('/api/sheets/status', (_req, res) => {
  try {
    const files = fs.readdirSync(SHEETS_DIR);
    const chaptersSet = new Set<number>();
    const meta: Record<number, { size: number; mtime: number }> = {};

    for (const f of files) {
      const match = f.match(/^0*([1-9]\d{0,2})\.(gif|png|jpe?g)$/i);
      if (match) {
        const ch = parseInt(match[1], 10);
        if (ch >= 1 && ch <= 600) {
          chaptersSet.add(ch);
          try {
            const stat = fs.statSync(path.join(SHEETS_DIR, f));
            meta[ch] = { size: stat.size, mtime: Math.floor(stat.mtimeMs) };
          } catch {}
        }
      }
    }

    const chapters = Array.from(chaptersSet).sort((a, b) => a - b);
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.json({ success: true, count: chapters.length, chapters, meta });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. Get sheet image for a specific chapter
app.get('/api/sheets/:chapter', (req, res) => {
  const chapter = parseInt(req.params.chapter, 10);
  if (isNaN(chapter)) {
    res.status(400).send('Invalid chapter number');
    return;
  }

  const found = findSheetFile(chapter);
  if (!found) {
    res.status(404).send('Sheet not found');
    return;
  }

  try {
    const stat = fs.statSync(found.filepath);
    const etag = `"${chapter}-${stat.size}-${Math.floor(stat.mtimeMs)}"`;

    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }

    res.setHeader('Content-Type', found.mime);
    res.setHeader('Content-Length', stat.size);
    res.setHeader('ETag', etag);
    res.setHeader('Last-Modified', stat.mtime.toUTCString());
    // Allow browser validation while ensuring immediate updates across devices
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(found.filepath);
    stream.pipe(res);
  } catch {
    res.setHeader('Content-Type', found.mime);
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    const stream = fs.createReadStream(found.filepath);
    stream.pipe(res);
  }
});

// 4. Batch upload sheets from Base64 data (useful for automatic sync from browser IndexedDB)
app.post('/api/sheets/batch', (req, res) => {
  try {
    const { sheets } = req.body;
    if (!Array.isArray(sheets)) {
      res.status(400).json({ success: false, error: 'sheets array is required' });
      return;
    }

    let savedCount = 0;
    for (const item of sheets) {
      const { chapter, dataUrl } = item;
      const chNum = Number(chapter);
      if (!chNum || !dataUrl) continue;

      let ext = 'gif';
      if (dataUrl.startsWith('data:image/png')) {
        ext = 'png';
      } else if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
        ext = 'jpg';
      }

      // Clean existing files for this chapter to prevent collision
      const padded = String(chNum).padStart(3, '0');
      const candidates = [`${padded}.gif`, `${chNum}.gif`, `${padded}.png`, `${chNum}.png`, `${padded}.jpg`, `${chNum}.jpg`, `${padded}.jpeg`, `${chNum}.jpeg`];
      for (const cf of candidates) {
        const cp = path.join(SHEETS_DIR, cf);
        if (fs.existsSync(cp)) {
          try { fs.unlinkSync(cp); } catch {}
        }
      }

      const base64Data = dataUrl.replace(/^data:image\/\w+;base64,/, '');
      const buffer = Buffer.from(base64Data, 'base64');
      const filename = getChapterFilename(chNum, ext);
      fs.writeFileSync(path.join(SHEETS_DIR, filename), buffer);
      savedCount++;
    }

    res.json({ success: true, count: savedCount });
  } catch (err: any) {
    console.error('Batch save error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 5. Upload ZIP file containing all sheet files
app.post('/api/sheets/upload-zip', async (req, res) => {
  try {
    const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body);
    if (!buffer || buffer.length === 0) {
      res.status(400).json({ success: false, error: 'Empty zip file buffer' });
      return;
    }

    const zip = await JSZip.loadAsync(buffer);
    let extractedCount = 0;
    const chaptersSaved: number[] = [];

    const entries = Object.keys(zip.files);
    for (const filename of entries) {
      const entry = zip.files[filename];
      if (entry.dir) continue;

      const lower = filename.toLowerCase();
      if (!lower.endsWith('.gif') && !lower.endsWith('.png') && !lower.endsWith('.jpg') && !lower.endsWith('.jpeg')) {
        continue;
      }

      // Extract chapter number from filename
      const baseName = path.basename(filename);
      const match = baseName.match(/(\d{1,3})/);
      if (!match) continue;

      const chapter = parseInt(match[1], 10);
      if (chapter < 1 || chapter > 600) continue;

      const content = await entry.async('nodebuffer');
      const ext = lower.endsWith('.png') ? 'png' : lower.endsWith('.jpg') || lower.endsWith('.jpeg') ? 'jpg' : 'gif';
      const targetFilename = getChapterFilename(chapter, ext);
      fs.writeFileSync(path.join(SHEETS_DIR, targetFilename), content);

      extractedCount++;
      chaptersSaved.push(chapter);
    }

    res.json({
      success: true,
      count: extractedCount,
      chapters: Array.from(new Set(chaptersSaved)).sort((a, b) => a - b),
    });
  } catch (err: any) {
    console.error('ZIP upload error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 6. Upload single sheet for a chapter
app.post('/api/sheets/:chapter', (req, res) => {
  try {
    const chapter = parseInt(req.params.chapter, 10);
    const { dataUrl } = req.body;
    if (isNaN(chapter) || !dataUrl) {
      res.status(400).json({ success: false, error: 'Invalid chapter or dataUrl' });
      return;
    }

    let ext = 'gif';
    if (dataUrl.startsWith('data:image/png')) {
      ext = 'png';
    } else if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
      ext = 'jpg';
    }

    // Clean up older formats for this chapter to avoid collision
    const padded = String(chapter).padStart(3, '0');
    const candidates = [`${padded}.gif`, `${chapter}.gif`, `${padded}.png`, `${chapter}.png`, `${padded}.jpg`, `${chapter}.jpg`, `${padded}.jpeg`, `${chapter}.jpeg`];
    for (const cf of candidates) {
      const cp = path.join(SHEETS_DIR, cf);
      if (fs.existsSync(cp)) {
        try { fs.unlinkSync(cp); } catch {}
      }
    }

    const base64Data = dataUrl.replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');
    const filename = getChapterFilename(chapter, ext);
    fs.writeFileSync(path.join(SHEETS_DIR, filename), buffer);

    res.json({ success: true, chapter, filename, size: buffer.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 7. Delete single sheet
app.delete('/api/sheets/:chapter', (req, res) => {
  try {
    const chapter = parseInt(req.params.chapter, 10);
    if (isNaN(chapter)) {
      res.status(400).json({ success: false, error: 'Invalid chapter' });
      return;
    }

    const found = findSheetFile(chapter);
    if (found && fs.existsSync(found.filepath)) {
      fs.unlinkSync(found.filepath);
    }

    res.json({ success: true, chapter });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 7-1. Check storage and sheet files integrity
app.get('/api/integrity/check', (_req, res) => {
  try {
    const files = fs.existsSync(SHEETS_DIR) ? fs.readdirSync(SHEETS_DIR) : [];
    const validChapters: number[] = [];
    const corruptFiles: string[] = [];

    for (const f of files) {
      const match = f.match(/^0*([1-9]\d{0,2})\.(gif|png|jpe?g)$/i);
      if (match) {
        const ch = parseInt(match[1], 10);
        try {
          const stat = fs.statSync(path.join(SHEETS_DIR, f));
          if (stat.size === 0) {
            corruptFiles.push(f);
          } else if (ch >= 1 && ch <= 558) {
            validChapters.push(ch);
          }
        } catch {
          corruptFiles.push(f);
        }
      }
    }

    const uniqueChapters = Array.from(new Set(validChapters)).sort((a, b) => a - b);
    const missingChapters: number[] = [];
    for (let i = 1; i <= 558; i++) {
      if (!uniqueChapters.includes(i)) {
        missingChapters.push(i);
      }
    }

    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      totalSheets: uniqueChapters.length,
      isComplete: uniqueChapters.length === 558 && missingChapters.length === 0,
      missingChapters,
      corruptFiles,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 8. Custom hymns metadata storage (titles and topics)
app.get('/api/hymns', (_req, res) => {
  try {
    if (fs.existsSync(HYMNS_FILE)) {
      const data = fs.readFileSync(HYMNS_FILE, 'utf-8');
      res.json({ success: true, hymns: JSON.parse(data) });
    } else {
      res.json({ success: true, hymns: null });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/hymns', (req, res) => {
  try {
    const { hymns } = req.body;
    if (!Array.isArray(hymns)) {
      res.status(400).json({ success: false, error: 'hymns array is required' });
      return;
    }
    fs.writeFileSync(HYMNS_FILE, JSON.stringify(hymns, null, 2), 'utf-8');
    res.json({ success: true, count: hymns.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Helper to find existing MIDI file for a chapter
function findMidiFile(chapter: number): string | null {
  const padded = String(chapter).padStart(3, '0');
  const candidates = [
    `${padded}.mid`,
    `${chapter}.mid`,
    `${padded}.midi`,
    `${chapter}.midi`,
  ];
  for (const c of candidates) {
    const p = path.join(MIDIS_DIR, c);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

// 9. MIDI Status
app.get('/api/midis/status', (_req, res) => {
  try {
    const files = fs.readdirSync(MIDIS_DIR);
    const chaptersSet = new Set<number>();
    for (const f of files) {
      const match = f.match(/^0*([1-9]\d{0,2})\.midi?$/i);
      if (match) {
        const ch = parseInt(match[1], 10);
        if (ch >= 1 && ch <= 558) chaptersSet.add(ch);
      }
    }
    const chapters = Array.from(chaptersSet).sort((a, b) => a - b);
    res.json({ success: true, count: chapters.length, chapters });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 10. Get MIDI file for chapter
app.get('/api/midis/:chapter', (req, res) => {
  const chapter = parseInt(req.params.chapter, 10);
  if (isNaN(chapter)) {
    res.status(400).send('Invalid chapter number');
    return;
  }
  const found = findMidiFile(chapter);
  if (!found) {
    res.status(404).send('MIDI not found');
    return;
  }
  res.setHeader('Content-Type', 'audio/midi');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  const stream = fs.createReadStream(found);
  stream.pipe(res);
});

// 11. Batch save MIDI from base64
app.post('/api/midis/batch', (req, res) => {
  try {
    const { midis } = req.body;
    if (!Array.isArray(midis)) {
      res.status(400).json({ success: false, error: 'midis array is required' });
      return;
    }
    let count = 0;
    for (const item of midis) {
      const { chapter, base64 } = item;
      if (!chapter || !base64) continue;
      const buffer = Buffer.from(base64, 'base64');
      const filename = `${String(chapter).padStart(3, '0')}.mid`;
      fs.writeFileSync(path.join(MIDIS_DIR, filename), buffer);
      count++;
    }
    res.json({ success: true, count });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 12. Delete all MIDIs
app.delete('/api/midis', (_req, res) => {
  try {
    const files = fs.readdirSync(MIDIS_DIR);
    for (const f of files) {
      fs.unlinkSync(path.join(MIDIS_DIR, f));
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= SHARED SELECTION (모든 사용자 공유 찬송가) =================

const sharedSelectionClients = new Set<express.Response>();

function readCurrentSharedSelection() {
  try {
    if (fs.existsSync(SHARED_SELECTION_FILE)) {
      const data = fs.readFileSync(SHARED_SELECTION_FILE, 'utf-8');
      const parsed = JSON.parse(data);
      if (parsed && parsed.isActive && Array.isArray(parsed.chapters) && parsed.chapters.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function broadcastSharedSelection(selection: any) {
  const payload = `data: ${JSON.stringify({ success: true, selection })}\n\n`;
  for (const client of sharedSelectionClients) {
    try {
      client.write(payload);
    } catch {
      sharedSelectionClients.delete(client);
    }
  }
}

// 12-0. Real-time SSE stream for shared selection
app.get('/api/shared-selection/stream', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();

  const initial = readCurrentSharedSelection();
  res.write(`data: ${JSON.stringify({ success: true, selection: initial })}\n\n`);

  sharedSelectionClients.add(res);

  const keepAlive = setInterval(() => {
    try {
      res.write(': keep-alive\n\n');
    } catch {
      clearInterval(keepAlive);
      sharedSelectionClients.delete(res);
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sharedSelectionClients.delete(res);
  });
});

// 12. Get shared selection
app.get('/api/shared-selection', (_req, res) => {
  try {
    res.set({
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
      'Pragma': 'no-cache',
      'Expires': '0',
      'Surrogate-Control': 'no-store',
    });
    const current = readCurrentSharedSelection();
    res.json({ success: true, selection: current });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 13. Save/Update shared selection
app.post('/api/shared-selection', (req, res) => {
  try {
    res.set({
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      'Pragma': 'no-cache',
    });
    const { title, chapters, notice, isActive = true, updatedBy = '관리자' } = req.body;

    if (!Array.isArray(chapters)) {
      res.status(400).json({ success: false, error: 'chapters must be an array of numbers' });
      return;
    }

    // Ensure STORAGE_DIR exists
    if (!fs.existsSync(STORAGE_DIR)) {
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }

    // Filter valid chapters
    const validChapters = chapters
      .map((c: any) => parseInt(c, 10))
      .filter((n: number) => !isNaN(n) && n >= 1 && n <= 558);

    if (validChapters.length === 0 || !isActive) {
      // Unshare / deactivate
      if (fs.existsSync(SHARED_SELECTION_FILE)) {
        try { fs.unlinkSync(SHARED_SELECTION_FILE); } catch {}
      }
      broadcastSharedSelection(null);
      res.json({ success: true, selection: null });
      return;
    }

    const record = {
      title: (title || '선택한 찬송가').trim(),
      chapters: validChapters,
      notice: (notice || '').trim(),
      isActive: true,
      updatedAt: new Date().toISOString(),
      updatedBy: (updatedBy || '관리자').trim(),
    };

    fs.writeFileSync(SHARED_SELECTION_FILE, JSON.stringify(record, null, 2), 'utf-8');
    broadcastSharedSelection(record);
    res.json({ success: true, selection: record });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 14. Delete / Clear shared selection
app.delete('/api/shared-selection', (_req, res) => {
  try {
    res.set({
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      'Pragma': 'no-cache',
    });
    if (fs.existsSync(SHARED_SELECTION_FILE)) {
      try {
        fs.unlinkSync(SHARED_SELECTION_FILE);
      } catch {}
    }
    broadcastSharedSelection(null);
    res.json({ success: true, selection: null });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 14-1. POST unshare endpoint for mobile proxy environments
app.post('/api/shared-selection/unshare', (_req, res) => {
  try {
    res.set({
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      'Pragma': 'no-cache',
    });
    if (fs.existsSync(SHARED_SELECTION_FILE)) {
      try {
        fs.unlinkSync(SHARED_SELECTION_FILE);
      } catch {}
    }
    broadcastSharedSelection(null);
    res.json({ success: true, selection: null });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= UNIFIED FULL-CODE HTML EXPORT =================

interface SourceFileEntry {
  path: string;
  content: string;
  lines: number;
  bytes: number;
}

function collectProjectSourceFiles(): SourceFileEntry[] {
  const rootDir = process.cwd();
  const rootFiles = [
    'package.json',
    'tsconfig.json',
    'vite.config.ts',
    'metadata.json',
    '.env.example',
    'index.html',
    'server.ts',
  ];

  const collectedPaths: string[] = [];
  for (const rf of rootFiles) {
    const abs = path.join(rootDir, rf);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      collectedPaths.push(rf);
    }
  }

  const srcDir = path.join(rootDir, 'src');
  if (fs.existsSync(srcDir) && fs.statSync(srcDir).isDirectory()) {
    const walk = (dir: string) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile()) {
          const rel = path.relative(rootDir, full).replace(/\\/g, '/');
          collectedPaths.push(rel);
        }
      }
    };
    walk(srcDir);
  }

  return collectedPaths.map((relPath) => {
    const abs = path.join(rootDir, relPath);
    const content = fs.readFileSync(abs, 'utf8');
    return {
      path: relPath,
      content,
      lines: content.split('\n').length,
      bytes: Buffer.byteLength(content, 'utf8'),
    };
  });
}

function buildUnifiedSourceText(files: SourceFileEntry[]): string {
  const totalLines = files.reduce((sum, f) => sum + f.lines, 0);
  const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);
  const nowStr = new Date().toISOString();

  const header = [
    '/* ============================================================================',
    ' * 구찬송가 (Old Hymn) - 전체 소스코드 통합본',
    ` * 생성 시각: ${nowStr}`,
    ` * 총 파일 수: ${files.length}개 | 총 라인 수: ${totalLines.toLocaleString()}줄 | 총 용량: ${(totalBytes / 1024).toFixed(1)} KB`,
    ' * 포함 파일 목록:',
    ...files.map((f, idx) => ` *   ${String(idx + 1).padStart(2, '0')}. ${f.path} (${f.lines}줄)`),
    ' * ============================================================================ */',
    '',
  ].join('\n');

  const body = files
    .map(
      (f, idx) =>
        `/* ==================== [${idx + 1}/${files.length}] FILE: ${f.path} (${f.lines}줄) ==================== */\n` +
        f.content.trimEnd() +
        `\n/* ==================== END OF FILE: ${f.path} ==================== */\n`
    )
    .join('\n');

  return header + '\n' + body;
}

function buildUnifiedSourceHtml(files: SourceFileEntry[]): string {
  const unifiedText = buildUnifiedSourceText(files);
  const totalLines = files.reduce((sum, f) => sum + f.lines, 0);
  const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);

  const payload = {
    generatedAt: new Date().toISOString(),
    totalFiles: files.length,
    totalLines,
    totalBytes,
    unifiedText,
    files: files.map((f) => ({
      path: f.path,
      lines: f.lines,
      bytes: f.bytes,
      content: f.content,
    })),
  };

  const safeJson = JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>구찬송가 - 전체 소스코드 통합본</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Pretendard", "Segoe UI", Roboto, sans-serif;
      background: #f5f5f4;
      color: #1c1917;
      display: flex;
      flex-direction: column;
      min-height: 100vh;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 20;
      background: #1c1917;
      color: #fafaf9;
      padding: 12px 16px;
      border-bottom: 1px solid #292524;
      box-shadow: 0 2px 8px rgba(0,0,0,0.12);
    }
    .header-inner {
      max-width: 1100px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .title-group h1 {
      margin: 0;
      font-size: 16px;
      font-weight: 800;
      color: #fbbf24;
    }
    .title-group p {
      margin: 3px 0 0;
      font-size: 12px;
      color: #d6d3d1;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    button, a.btn {
      appearance: none;
      border: 0;
      border-radius: 10px;
      padding: 9px 14px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      text-decoration: none;
      transition: transform 0.1s ease, opacity 0.15s ease;
    }
    button:active, a.btn:active { transform: scale(0.97); }
    .btn-primary { background: #b45309; color: #fff; }
    .btn-primary:hover { background: #92400e; }
    .btn-secondary { background: #44403c; color: #f5f5f4; }
    .btn-secondary:hover { background: #57534e; }
    .btn-light { background: #e7e5e4; color: #1c1917; }
    .btn-light:hover { background: #d6d3d1; }
    main {
      max-width: 1100px;
      width: 100%;
      margin: 14px auto;
      padding: 0 12px 24px;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .panel {
      background: #fff;
      border: 1px solid #e7e5e4;
      border-radius: 14px;
      padding: 12px 14px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.04);
    }
    .file-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      max-height: 165px;
      overflow-y: auto;
      padding-top: 8px;
    }
    .chip {
      border: 1px solid #d6d3d1;
      background: #fafaf9;
      color: #44403c;
      border-radius: 999px;
      padding: 5px 10px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
    .chip.active {
      background: #92400e;
      color: #fff;
      border-color: #92400e;
    }
    .code-wrap {
      flex: 1;
      display: flex;
      flex-direction: column;
      background: #1c1917;
      border-radius: 14px;
      overflow: hidden;
      border: 1px solid #292524;
      min-height: 62vh;
    }
    .code-bar {
      background: #292524;
      color: #d6d3d1;
      padding: 8px 14px;
      font-size: 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    textarea#code-output {
      width: 100%;
      flex: 1;
      min-height: 60vh;
      border: 0;
      outline: 0;
      resize: vertical;
      background: #1c1917;
      color: #f5f5f4;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 12px;
      line-height: 1.5;
      padding: 14px;
      tab-size: 2;
      white-space: pre;
      overflow-wrap: normal;
      overflow-x: auto;
    }
    #toast {
      position: fixed;
      bottom: 24px;
      left: 50%;
      transform: translateX(-50%);
      background: #065f46;
      color: #fff;
      padding: 10px 18px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 700;
      box-shadow: 0 6px 20px rgba(0,0,0,0.25);
      display: none;
      z-index: 50;
    }
  </style>
</head>
<body>
  <header>
    <div class="header-inner">
      <div class="title-group">
        <h1>구찬송가 전체 소스코드 통합 HTML</h1>
        <p id="meta-summary">총 ${files.length}개 파일 · ${totalLines.toLocaleString()}줄 · ${(totalBytes / 1024).toFixed(1)} KB</p>
      </div>
      <div class="actions">
        <button type="button" class="btn-primary" id="btn-copy-all">📋 전체 코드 한 번에 복사</button>
        <button type="button" class="btn-secondary" id="btn-select-all">☑️ 전체 선택</button>
        <button type="button" class="btn-secondary" id="btn-download-html">💾 HTML 저장</button>
        <button type="button" class="btn-secondary" id="btn-download-txt">📄 TXT 저장</button>
        <a href="/" class="btn btn-light">앱으로 돌아가기</a>
      </div>
    </div>
  </header>

  <main>
    <div class="panel">
      <div style="font-size:12px;font-weight:700;color:#44403c;">
        보기 대상 선택 (기본값: 모든 파일이 하나로 통합되어 있습니다)
      </div>
      <div class="file-chips" id="file-chips"></div>
    </div>

    <div class="code-wrap">
      <div class="code-bar">
        <span id="current-view-label">전체 통합 코드 (${files.length}개 파일)</span>
        <span id="current-view-stats">${totalLines.toLocaleString()}줄</span>
      </div>
      <textarea id="code-output" readonly spellcheck="false"></textarea>
    </div>
  </main>

  <div id="toast">클립보드에 복사되었습니다!</div>

  <script id="code-payload" type="application/json">${safeJson}</script>
  <script>
    (function() {
      var data = JSON.parse(document.getElementById('code-payload').textContent);
      var textarea = document.getElementById('code-output');
      var chipsContainer = document.getElementById('file-chips');
      var viewLabel = document.getElementById('current-view-label');
      var viewStats = document.getElementById('current-view-stats');
      var toast = document.getElementById('toast');
      var toastTimer = null;

      function showToast(msg) {
        toast.textContent = msg;
        toast.style.display = 'block';
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function() { toast.style.display = 'none'; }, 2800);
      }

      function setView(mode) {
        var buttons = chipsContainer.querySelectorAll('.chip');
        for (var i = 0; i < buttons.length; i++) {
          buttons[i].classList.toggle('active', buttons[i].getAttribute('data-mode') === mode);
        }
        if (mode === '__ALL__') {
          textarea.value = data.unifiedText;
          viewLabel.textContent = '전체 통합 코드 (' + data.totalFiles + '개 파일)';
          viewStats.textContent = data.totalLines.toLocaleString() + '줄 · ' + (data.totalBytes / 1024).toFixed(1) + ' KB';
        } else {
          var found = null;
          for (var j = 0; j < data.files.length; j++) {
            if (data.files[j].path === mode) { found = data.files[j]; break; }
          }
          if (found) {
            textarea.value = found.content;
            viewLabel.textContent = found.path;
            viewStats.textContent = found.lines.toLocaleString() + '줄 · ' + (found.bytes / 1024).toFixed(1) + ' KB';
          }
        }
        textarea.scrollTop = 0;
      }

      var allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.className = 'chip active';
      allBtn.setAttribute('data-mode', '__ALL__');
      allBtn.textContent = '★ 전체 통합본 (' + data.totalFiles + '개 파일)';
      allBtn.onclick = function() { setView('__ALL__'); };
      chipsContainer.appendChild(allBtn);

      for (var i = 0; i < data.files.length; i++) {
        (function(f) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'chip';
          btn.setAttribute('data-mode', f.path);
          btn.textContent = f.path;
          btn.onclick = function() { setView(f.path); };
          chipsContainer.appendChild(btn);
        })(data.files[i]);
      }

      setView('__ALL__');

      document.getElementById('btn-select-all').onclick = function() {
        textarea.focus();
        textarea.select();
        textarea.setSelectionRange(0, textarea.value.length);
        showToast('전체 코드가 선택되었습니다.');
      };

      document.getElementById('btn-copy-all').onclick = function() {
        var textToCopy = textarea.value;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(textToCopy).then(function() {
            showToast('전체 코드(' + textToCopy.length.toLocaleString() + '자)가 복사되었습니다!');
          }).catch(function() {
            textarea.focus();
            textarea.select();
            textarea.setSelectionRange(0, textToCopy.length);
            try {
              document.execCommand('copy');
              showToast('전체 코드가 복사되었습니다!');
            } catch (e) {
              showToast('자동 복사가 제한되었습니다. 선택된 상태에서 복사(Ctrl+C)를 눌러주세요.');
            }
          });
        } else {
          textarea.focus();
          textarea.select();
          textarea.setSelectionRange(0, textToCopy.length);
          try {
            document.execCommand('copy');
            showToast('전체 코드가 복사되었습니다!');
          } catch (e) {
            showToast('선택된 상태에서 복사(Ctrl+C)를 눌러주세요.');
          }
        }
      };

      document.getElementById('btn-download-txt').onclick = function() {
        var blob = new Blob([textarea.value], { type: 'text/plain;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'old-hymn-full-code.txt';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      };

      document.getElementById('btn-download-html').onclick = function() {
        var html = '<!doctype html>' + document.documentElement.outerHTML;
        var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'old-hymn-full-code.html';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      };
    })();
  </script>
</body>
</html>`;
}

app.get('/api/full-code', (req, res) => {
  try {
    const files = collectProjectSourceFiles();
    const unifiedText = buildUnifiedSourceText(files);
    res.set({
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      Pragma: 'no-cache',
    });
    if (req.query.format === 'text') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.send(unifiedText);
      return;
    }
    res.json({
      success: true,
      totalFiles: files.length,
      totalLines: files.reduce((s, f) => s + f.lines, 0),
      totalBytes: files.reduce((s, f) => s + f.bytes, 0),
      unifiedText,
      files,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

const handleServeFullCodeHtml = (_req: express.Request, res: express.Response) => {
  try {
    const files = collectProjectSourceFiles();
    if (files.length === 0) {
      const staticCandidates = [
        path.join(process.cwd(), 'dist', 'full-code.html'),
        path.join(process.cwd(), 'public', 'full-code.html'),
      ];
      for (const candidate of staticCandidates) {
        if (fs.existsSync(candidate)) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.sendFile(candidate);
          return;
        }
      }
    }
    const html = buildUnifiedSourceHtml(files);
    res.set({
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      Pragma: 'no-cache',
    });
    res.send(html);
  } catch (err: any) {
    res.status(500).send(`<pre>Error generating unified code HTML: ${err.message}</pre>`);
  }
};

app.get('/full-code.html', handleServeFullCodeHtml);
app.get('/code.html', handleServeFullCodeHtml);

// ================= VITE MIDDLEWARE & STATIC =================

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    // Express v5 uses '*all'
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Hymn server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
