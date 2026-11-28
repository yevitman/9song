import JSZip from 'jszip';
import { Hymn } from '../types';
import { classifyHymnTopics } from '../data/topicClassification';

export function parseHymnIndexText(rawText: string, existingHymns: Map<number, Hymn>): Hymn[] {
  const text = rawText.trim();
  if (!text) return [];

  // 1. Try JSON Array parsing first
  if (text.startsWith('[') && text.endsWith(']')) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        const result: Hymn[] = [];
        for (const item of parsed) {
          const ch = Number(item.chapter ?? item.num ?? item.no ?? item.장 ?? item.장번호);
          const title = String(item.title ?? item.name ?? item.제목 ?? item.찬송가명 ?? '').trim();
          if (ch && !isNaN(ch) && ch > 0 && title) {
            const existing = existingHymns.get(ch);
            result.push({
              chapter: ch,
              title,
              topics: existing ? existing.topics : [],
              hasSheet: existing ? existing.hasSheet : false,
            });
          }
        }
        if (result.length > 0) {
          result.sort((a, b) => a.chapter - b.chapter);
          return result;
        }
      }
    } catch {
      // Continue to line-by-line parsing
    }
  }

  // 2. Line-by-line parsing
  const clean = text.replace(/\uFEFF|\u200B/g, '');
  const lines = clean.split(/\r?\n/);
  const hymnMap = new Map<number, Hymn>();

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^(장|번호|no\.?|chapter|index|순번)\s*[,|\t]/i.test(line)) continue;

    let chapter: number | null = null;
    let title = '';

    // CSV / TSV format
    if (line.includes(',') || line.includes('\t') || line.includes('|') || line.includes(';')) {
      const delimiter = line.includes('\t') ? '\t' : line.includes(',') ? ',' : line.includes('|') ? '|' : ';';
      const parts = line.split(delimiter);
      if (parts.length >= 2) {
        const chStr = parts[0].replace(/[^0-9]/g, '');
        if (chStr) {
          chapter = parseInt(chStr, 10);
          title = parts.slice(1).join(delimiter).trim();
        }
      }
    }

    // Bracketed formats: [1] 만복의 근원
    if (!chapter || !title) {
      const match = line.match(/^[\[\(\{<](?:제\s*)?(\d{1,4})(?:\s*장)?[\]\)\}>]\s*[-:.]?\s*(.+)$/);
      if (match) {
        chapter = parseInt(match[1], 10);
        title = match[2].trim();
      }
    }

    // Standard numbered prefix: 1장 만복의 근원 or 1. 만복의 근원
    if (!chapter || !title) {
      const match = line.match(/^(?:제\s*)?(\d{1,4})\s*(?:장|\.|\:|\-|\_)?\s*(.+)$/);
      if (match) {
        chapter = parseInt(match[1], 10);
        title = match[2].trim();
      }
    }

    // Space separated: 1 만복의 근원
    if (!chapter || !title) {
      const match = line.match(/^(\d{1,4})\s+(.+)$/);
      if (match) {
        chapter = parseInt(match[1], 10);
        title = match[2].trim();
      }
    }

    // Suffix format: 만복의 근원 1장
    if (!chapter || !title) {
      const match = line.match(/^(.+?)\s+[-:.]?\s*(?:제\s*)?(\d{1,4})\s*(?:장)?$/);
      if (match) {
        title = match[1].trim();
        chapter = parseInt(match[2], 10);
      }
    }

    if (title) {
      title = title.replace(/^["'“”‘’]|["'“”‘’]$/g, '').trim();
      title = title.replace(/^[-:.]\s*/, '').trim();
    }

    if (chapter && chapter > 0 && chapter <= 600 && title) {
      const existing = existingHymns.get(chapter);
      const topics = existing && existing.topics && existing.topics.length > 0
        ? existing.topics
        : classifyHymnTopics(chapter);

      hymnMap.set(chapter, {
        chapter,
        title,
        topics,
        hasSheet: existing ? existing.hasSheet : false,
      });
    }
  }

  const result = Array.from(hymnMap.values());
  result.sort((a, b) => a.chapter - b.chapter);
  return result;
}

export async function extractGifSheetsFromZip(
  file: File,
  onProgress?: (percent: number, message: string) => void
): Promise<{ chapter: number; blob: Blob }[]> {
  const zip = new JSZip();
  if (onProgress) onProgress(0, 'ZIP 파일 압축을 읽는 중...');

  const loadedZip = await zip.loadAsync(file);
  const gifFiles: JSZip.JSZipObject[] = [];

  loadedZip.forEach((relativePath, zipEntry) => {
    if (!zipEntry.dir && /\.gif$/i.test(relativePath)) {
      gifFiles.push(zipEntry);
    }
  });

  const total = gifFiles.length;
  if (total === 0) {
    throw new Error('ZIP 파일 내에 .gif 악보 파일이 발견되지 않았습니다. 파일 형식을 확인해 주세요.');
  }

  const results: { chapter: number; blob: Blob }[] = [];
  const processedChapters = new Set<number>();

  for (let i = 0; i < total; i++) {
    const entry = gifFiles[i];
    const filename = entry.name.split('/').pop() || entry.name;
    const match = filename.match(/(\d+)/);

    if (match) {
      const chapter = parseInt(match[1], 10);
      if (chapter > 0) {
        const arrayBuffer = await entry.async('blob');
        const gifBlob = new Blob([arrayBuffer], { type: 'image/gif' });
        results.push({ chapter, blob: gifBlob });
        processedChapters.add(chapter);
      }
    }

    if (onProgress && (i % 10 === 0 || i === total - 1)) {
      onProgress(i + 1, `악보 추출 중... (${i + 1}/${total})`);
    }
  }

  return results;
}
