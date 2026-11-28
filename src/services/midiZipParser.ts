import JSZip from 'jszip';
import { getTongilHymnTitle } from '../data/tongilHymns';

export interface MatchedMidiItem {
  chapter: number;
  filename: string;
  hymnTitle: string;
  data: ArrayBuffer;
  size: number;
}

export interface DuplicateMidiItem {
  chapter: number;
  filename: string;
  originalFilename: string;
}

export interface UnmatchedMidiItem {
  filename: string;
  reason: string;
}

export interface MidiZipAnalysisResult {
  totalMidiFilesFound: number;
  matchedList: MatchedMidiItem[];
  duplicatesList: DuplicateMidiItem[];
  unmatchedList: UnmatchedMidiItem[];
  missingChapters: number[];
  successCount: number;
}

/**
 * Extract chapter number from filename
 * Rules:
 *  001.mid -> 1
 *  010.mid -> 10
 *  100.mid -> 100
 *  558.mid -> 558
 */
export function extractChapterFromMidiFilename(filename: string): number | null {
  const baseName = filename.split('/').pop() || filename;

  // Ignore OS metadata files
  if (baseName.startsWith('._') || filename.includes('__MACOSX')) {
    return null;
  }

  // Must have .mid or .midi extension
  if (!/\.midi?$/i.test(baseName)) {
    return null;
  }

  // Find number in filename
  const match = baseName.match(/(\d+)/);
  if (!match) {
    return null;
  }

  const num = parseInt(match[1], 10);
  if (num >= 1 && num <= 558) {
    return num;
  }

  return null;
}

/**
 * Parses a ZIP file containing MIDI files, matching them to 1~558 hymn chapters
 */
export async function parseMidiZipFile(
  zipFileOrBuffer: File | ArrayBuffer,
  onProgress?: (percent: number, currentFile: string) => void
): Promise<MidiZipAnalysisResult> {
  const zip = await JSZip.loadAsync(zipFileOrBuffer);
  const fileEntries = Object.keys(zip.files).filter((name) => {
    const entry = zip.files[name];
    if (entry.dir) return false;
    const lower = name.toLowerCase();
    return (lower.endsWith('.mid') || lower.endsWith('.midi')) && !name.includes('__MACOSX') && !name.split('/').pop()?.startsWith('._');
  });

  const matchedMap = new Map<number, MatchedMidiItem>();
  const duplicatesList: DuplicateMidiItem[] = [];
  const unmatchedList: UnmatchedMidiItem[] = [];

  let processedCount = 0;

  for (const filename of fileEntries) {
    processedCount++;
    const baseName = filename.split('/').pop() || filename;

    if (onProgress) {
      onProgress(Math.round((processedCount / fileEntries.length) * 100), baseName);
    }

    const chapter = extractChapterFromMidiFilename(filename);

    if (chapter === null) {
      // Check if it has digits out of range or no digits
      const digitsMatch = baseName.match(/(\d+)/);
      if (digitsMatch) {
        unmatchedList.push({
          filename: baseName,
          reason: `1~558장 범위 벗어남 (${digitsMatch[1]})`,
        });
      } else {
        unmatchedList.push({
          filename: baseName,
          reason: '장 번호 숫자 없음',
        });
      }
      continue;
    }

    // Check duplicate
    if (matchedMap.has(chapter)) {
      const existing = matchedMap.get(chapter)!;
      duplicatesList.push({
        chapter,
        filename: baseName,
        originalFilename: existing.filename,
      });
      continue;
    }

    // Read ArrayBuffer
    const entry = zip.files[filename];
    const arrayBuffer = await entry.async('arraybuffer');
    const hymnTitle = getTongilHymnTitle(chapter) || `${chapter}장`;

    matchedMap.set(chapter, {
      chapter,
      filename: baseName,
      hymnTitle,
      data: arrayBuffer,
      size: arrayBuffer.byteLength,
    });
  }

  // Sort matched list by chapter ascending
  const matchedList = Array.from(matchedMap.values()).sort((a, b) => a.chapter - b.chapter);

  // Compute missing chapters from 1 to 558
  const missingChapters: number[] = [];
  for (let ch = 1; ch <= 558; ch++) {
    if (!matchedMap.has(ch)) {
      missingChapters.push(ch);
    }
  }

  return {
    totalMidiFilesFound: fileEntries.length,
    matchedList,
    duplicatesList,
    unmatchedList,
    missingChapters,
    successCount: matchedList.length,
  };
}
