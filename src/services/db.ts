import { Hymn, DatabaseIntegrityReport } from '../types';
import { TONGIL_HYMNS, getTongilHymnTitle } from '../data/tongilHymns';
import { classifyHymnTopics } from '../data/topicClassification';

const DB_NAME = 'OldHymnalDB';
const DB_VERSION = 1;
const STORE_HYMNS = 'hymns';
const STORE_SHEETS = 'sheets';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_HYMNS)) {
        db.createObjectStore(STORE_HYMNS, { keyPath: 'chapter' });
      }
      if (!db.objectStoreNames.contains(STORE_SHEETS)) {
        db.createObjectStore(STORE_SHEETS);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getAllHymns(): Promise<Hymn[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HYMNS, 'readonly');
    const store = tx.objectStore(STORE_HYMNS);
    const request = store.getAll();

    request.onsuccess = () => {
      const hymns = (request.result as Hymn[]) || [];
      hymns.sort((a, b) => a.chapter - b.chapter);
      resolve(hymns);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function getHymn(chapter: number): Promise<Hymn | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HYMNS, 'readonly');
    const store = tx.objectStore(STORE_HYMNS);
    const request = store.get(chapter);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveHymns(hymns: Hymn[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HYMNS, 'readwrite');
    const store = tx.objectStore(STORE_HYMNS);

    for (const hymn of hymns) {
      store.put(hymn);
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function updateHymnTopics(chapter: number, topics: string[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HYMNS, 'readwrite');
    const store = tx.objectStore(STORE_HYMNS);
    const req = store.get(chapter);

    req.onsuccess = () => {
      if (req.result) {
        const hymn = req.result as Hymn;
        hymn.topics = topics;
        store.put(hymn);
      } else {
        const title = getTongilHymnTitle(chapter) || `${chapter}장`;
        const hymn: Hymn = {
          chapter,
          title,
          topics,
          hasSheet: false,
        };
        store.put(hymn);
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function updateHymnTitle(chapter: number, newTitle: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HYMNS, 'readwrite');
    const store = tx.objectStore(STORE_HYMNS);
    const req = store.get(chapter);

    req.onsuccess = () => {
      if (req.result) {
        const hymn = req.result as Hymn;
        hymn.title = newTitle.trim();
        store.put(hymn);
      } else {
        const hymn: Hymn = {
          chapter,
          title: newTitle.trim(),
          topics: classifyHymnTopics(chapter),
          hasSheet: false,
        };
        store.put(hymn);
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function applyTongilHymnIndex(force: boolean = false): Promise<number> {
  const db = await openDB();
  const sheetKeys = await getAllSheetChapterKeys();
  const sheetKeySet = new Set(sheetKeys);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HYMNS, 'readwrite');
    const store = tx.objectStore(STORE_HYMNS);
    const req = store.getAll();

    req.onsuccess = () => {
      const existing = (req.result as Hymn[]) || [];
      const validHymns = existing.filter((h) => h && typeof h.chapter === 'number' && !isNaN(h.chapter));
      const existingMap = new Map(validHymns.map((h) => [h.chapter, h]));

      const ch452 = existingMap.get(452);
      const isOutdated452 = ch452 && typeof ch452.title === 'string' && ch452.title.includes('소원');
      const needsInit = force || validHymns.length === 0 || isOutdated452;

      for (const standard of TONGIL_HYMNS) {
        const prev = existingMap.get(standard.chapter);
        if (needsInit || !prev || !prev.title) {
          const hasValidTopics = prev && Array.isArray(prev.topics) && prev.topics.length > 0;
          const hymn: Hymn = {
            chapter: standard.chapter,
            title: standard.title,
            topics: hasValidTopics && !isOutdated452
              ? (prev.topics as string[])
              : classifyHymnTopics(standard.chapter),
            hasSheet: sheetKeySet.has(standard.chapter),
          };
          store.put(hymn);
        } else {
          const currentSheetStatus = sheetKeySet.has(standard.chapter);
          if (prev.hasSheet !== currentSheetStatus) {
            prev.hasSheet = currentSheetStatus;
            store.put(prev);
          }
        }
      }

      resolve(TONGIL_HYMNS.length);
    };

    tx.oncomplete = () => resolve(TONGIL_HYMNS.length);
    tx.onerror = () => reject(tx.error);
    req.onerror = () => reject(req.error);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function getLocalSheet(chapter: number): Promise<Blob | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SHEETS, 'readonly');
    const store = tx.objectStore(STORE_SHEETS);
    const request = store.get(chapter);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveLocalSheetOnly(chapter: number, blob: Blob): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_SHEETS, 'readwrite');
    tx.objectStore(STORE_SHEETS).put(blob, chapter);
  } catch {
    // ignore
  }
}

export async function saveSheet(
  chapter: number,
  blob: Blob
): Promise<{ success: boolean; serverSynced: boolean; error?: string }> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_SHEETS, STORE_HYMNS], 'readwrite');
    const sheetStore = tx.objectStore(STORE_SHEETS);
    const hymnStore = tx.objectStore(STORE_HYMNS);

    sheetStore.put(blob, chapter);

    const hymnReq = hymnStore.get(chapter);
    hymnReq.onsuccess = () => {
      if (hymnReq.result) {
        const hymn = hymnReq.result as Hymn;
        hymn.hasSheet = true;
        hymnStore.put(hymn);
      } else {
        const title = getTongilHymnTitle(chapter) || `통일찬송가 ${chapter}장`;
        const hymn: Hymn = {
          chapter,
          title,
          topics: classifyHymnTopics(chapter),
          hasSheet: true,
        };
        hymnStore.put(hymn);
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  // Await and verify sync to central server so other devices get it immediately
  let serverSynced = false;
  let serverError: string | undefined;
  try {
    const dataUrl = await blobToDataUrl(blob);
    const res = await fetch(`/api/sheets/${chapter}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl }),
    });
    if (res.ok) {
      serverSynced = true;
    } else {
      serverError = `서버 응답 오류 (상태코드: ${res.status})`;
    }
  } catch (err: any) {
    serverError = err.message || '서버 통신 실패';
    console.warn(`서버 업로드 비동기 연결 경고 (${chapter}장):`, err);
  }

  return { success: true, serverSynced, error: serverError };
}

export async function saveMultipleSheets(
  items: { chapter: number; blob: Blob }[],
  onProgress?: (saved: number, total: number) => void
): Promise<number> {
  if (items.length === 0) return 0;
  const db = await openDB();
  const chunkSize = 25;
  let savedCount = 0;

  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_SHEETS, STORE_HYMNS], 'readwrite');
      const sheetStore = tx.objectStore(STORE_SHEETS);
      const hymnStore = tx.objectStore(STORE_HYMNS);

      for (const item of chunk) {
        sheetStore.put(item.blob, item.chapter);

        const hymnReq = hymnStore.get(item.chapter);
        hymnReq.onsuccess = () => {
          if (hymnReq.result) {
            const hymn = hymnReq.result as Hymn;
            hymn.hasSheet = true;
            hymnStore.put(hymn);
          } else {
            const title = getTongilHymnTitle(item.chapter) || `통일찬송가 ${item.chapter}장`;
            const hymn: Hymn = {
              chapter: item.chapter,
              title,
              topics: classifyHymnTopics(item.chapter),
              hasSheet: true,
            };
            hymnStore.put(hymn);
          }
        };
      }

      tx.oncomplete = () => {
        savedCount += chunk.length;
        if (onProgress) {
          onProgress(savedCount, items.length);
        }
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    });

    // Also sync chunk to central server
    try {
      const batchPayload = await Promise.all(
        chunk.map(async (c) => ({
          chapter: c.chapter,
          dataUrl: await blobToDataUrl(c.blob),
        }))
      );
      fetch('/api/sheets/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sheets: batchPayload }),
      }).catch(() => {});
    } catch {
      // ignore
    }
  }

  return savedCount;
}

export function getSheetDirectUrl(chapter: number): string {
  return `/api/sheets/${chapter}`;
}

export async function getSheet(chapter: number, forceRefresh = false): Promise<Blob | undefined> {
  // 1. Check local IndexedDB first for instant rendering if not forceRefresh
  if (!forceRefresh) {
    try {
      const local = await getLocalSheet(chapter);
      if (local && local instanceof Blob && local.size > 0) return local;
    } catch {
      // proceed to server
    }
  }

  // 2. Fetch from centralized server
  try {
    const url = forceRefresh ? `/api/sheets/${chapter}?t=${Date.now()}` : `/api/sheets/${chapter}`;
    const res = await fetch(url);
    if (res.ok) {
      const blob = await res.blob();
      if (blob && blob.size > 0) {
        // Cache to local IndexedDB asynchronously without blocking
        saveLocalSheetOnly(chapter, blob).catch((err) => {
          console.warn(`Local cache quota warning for sheet ${chapter}:`, err);
        });
        return blob;
      }
    }
  } catch (err) {
    console.warn(`Failed to fetch sheet ${chapter} from server:`, err);
  }

  // If force refresh failed, fallback to local cache
  if (forceRefresh) {
    try {
      const local = await getLocalSheet(chapter);
      if (local && local instanceof Blob && local.size > 0) return local;
    } catch {
      // ignore
    }
  }

  return undefined;
}

export async function deleteSheet(chapter: number): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_SHEETS, STORE_HYMNS], 'readwrite');
    const sheetStore = tx.objectStore(STORE_SHEETS);
    const hymnStore = tx.objectStore(STORE_HYMNS);

    sheetStore.delete(chapter);

    const hymnReq = hymnStore.get(chapter);
    hymnReq.onsuccess = () => {
      if (hymnReq.result) {
        const hymn = hymnReq.result as Hymn;
        hymn.hasSheet = false;
        hymnStore.put(hymn);
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  // Delete from server in background
  try {
    fetch(`/api/sheets/${chapter}`, { method: 'DELETE' }).catch(() => {});
  } catch {
    // ignore
  }
}

export async function hasSheet(chapter: number): Promise<boolean> {
  const local = await getLocalSheet(chapter);
  if (local) return true;
  try {
    const res = await fetch('/api/sheets/status');
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.chapters)) {
        return data.chapters.includes(chapter);
      }
    }
  } catch {
    // ignore
  }
  return false;
}

export async function getAllSheetChapterKeys(): Promise<number[]> {
  let localKeys: number[] = [];
  try {
    const db = await openDB();
    localKeys = await new Promise<number[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SHEETS, 'readonly');
      const store = tx.objectStore(STORE_SHEETS);
      const request = store.getAllKeys();

      request.onsuccess = () => {
        const keys = (request.result as number[]) || [];
        resolve(keys);
      };
      request.onerror = () => reject(request.error);
    });
  } catch {
    localKeys = [];
  }

  // Fetch server status and merge
  try {
    const res = await fetch('/api/sheets/status');
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.chapters)) {
        const set = new Set<number>([...localKeys, ...data.chapters]);
        return Array.from(set).sort((a, b) => a - b);
      }
    }
  } catch {
    // ignore
  }

  return localKeys.sort((a, b) => a - b);
}

export async function syncLocalSheetsToServer(
  onProgress?: (synced: number, total: number) => void,
  forceOverwriteAll = false
): Promise<number> {
  try {
    const db = await openDB();
    const localKeys = await new Promise<number[]>((resolve) => {
      const tx = db.transaction(STORE_SHEETS, 'readonly');
      const req = tx.objectStore(STORE_SHEETS).getAllKeys();
      req.onsuccess = () => resolve((req.result as number[]) || []);
      req.onerror = () => resolve([]);
    });

    if (localKeys.length === 0) return 0;

    let serverChapters: number[] = [];
    let serverMeta: Record<number, { size: number; mtime: number }> = {};
    try {
      const res = await fetch('/api/sheets/status');
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.chapters)) {
          serverChapters = data.chapters;
          if (data.meta) serverMeta = data.meta;
        }
      }
    } catch {
      return 0;
    }

    const serverSet = new Set(serverChapters);
    const chaptersToSync: number[] = [];

    if (forceOverwriteAll) {
      chaptersToSync.push(...localKeys);
    } else {
      for (const ch of localKeys) {
        if (!serverSet.has(ch)) {
          chaptersToSync.push(ch);
        } else {
          // Compare size: if local blob size != server size, it is modified or stitched!
          try {
            const localBlob = await getLocalSheet(ch);
            if (localBlob && serverMeta[ch] && Math.abs(localBlob.size - serverMeta[ch].size) > 5) {
              chaptersToSync.push(ch);
            }
          } catch {
            // ignore
          }
        }
      }
    }

    if (chaptersToSync.length === 0) return 0;

    const batchSize = 25;
    let totalSynced = 0;

    for (let i = 0; i < chaptersToSync.length; i += batchSize) {
      const chunk = chaptersToSync.slice(i, i + batchSize);
      const sheetsPayload: { chapter: number; dataUrl: string }[] = [];

      for (const ch of chunk) {
        const blob = await getLocalSheet(ch);
        if (blob) {
          const dataUrl = await blobToDataUrl(blob);
          sheetsPayload.push({ chapter: ch, dataUrl });
        }
      }

      if (sheetsPayload.length > 0) {
        await fetch('/api/sheets/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sheets: sheetsPayload }),
        });
        totalSynced += sheetsPayload.length;
        if (onProgress) {
          onProgress(totalSynced, chaptersToSync.length);
        }
      }
    }

    return totalSynced;
  } catch (err) {
    console.warn('Sync local sheets to server failed:', err);
    return 0;
  }
}

export async function clearAllData(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_HYMNS, STORE_SHEETS], 'readwrite');
    tx.objectStore(STORE_HYMNS).clear();
    tx.objectStore(STORE_SHEETS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearTopicsAndHymnsOnly(): Promise<void> {
  const db = await openDB();
  const sheetKeys = await getAllSheetChapterKeys();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HYMNS, 'readwrite');
    const store = tx.objectStore(STORE_HYMNS);
    store.clear();

    for (const ch of sheetKeys) {
      const hymn: Hymn = {
        chapter: ch,
        title: `${ch}장`,
        topics: [],
        hasSheet: true,
      };
      store.put(hymn);
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllTopics(): Promise<void> {
  const hymns = await getAllHymns();
  const updated = hymns.map((h) => ({ ...h, topics: [] }));
  await saveHymns(updated);
}

/**
 * 데이터베이스 무결성 정밀 점검 및 손상된 악보 인덱스 복구
 * - 1~558장 찬송가 목차, 제목, 주제 분류 상태 검증
 * - 중앙 서버 악보(storage/sheets)와 로컬 IndexedDB 악보 상태 전수 검사
 * - 누락되거나 손상된 찬송가 레코드 및 악보 연결 인덱스(hasSheet) 자동 복구
 * - 비정상/손상된 데이터 정리 및 상세 진단 리포트 생성
 */
export async function verifyAndRepairDatabaseIntegrity(): Promise<DatabaseIntegrityReport> {
  const details: string[] = [];
  let repairedHymnsCount = 0;
  let corruptedEntriesRemoved = 0;

  // 1. 중앙 서버 악보 저장소 상태 및 파일 무결성 확인
  let serverChapters: number[] = [];
  try {
    const res = await fetch('/api/sheets/status');
    if (res.ok) {
      const data = await res.json();
      if (data && data.success && Array.isArray(data.chapters)) {
        serverChapters = data.chapters;
      }
    }
    details.push(`중앙 서버 악보 저장소 확인: 총 ${serverChapters.length}곡 악보 파일 보유`);
  } catch (err) {
    details.push(`중앙 서버 악보 상태 확인 경고: ${String(err)}`);
  }

  // 2. 로컬 브라우저 IndexedDB 연결 확인 및 손상 데이터 정리
  const db = await openDB();

  let localSheetKeys: number[] = [];
  try {
    const sheetTx = db.transaction(STORE_SHEETS, 'readwrite');
    const sheetStore = sheetTx.objectStore(STORE_SHEETS);
    const rawKeys = await new Promise<any[]>((resolve, reject) => {
      const req = sheetStore.getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });

    for (const k of rawKeys) {
      const numKey = Number(k);
      if (isNaN(numKey) || numKey < 1 || numKey > 558) {
        sheetStore.delete(k);
        corruptedEntriesRemoved++;
        details.push(`비정상 악보 키(ID: ${String(k)}) 정리 완료`);
      } else {
        localSheetKeys.push(numKey);
      }
    }
  } catch (err) {
    details.push(`로컬 악보 저장소 점검 중 주의: ${String(err)}`);
  }

  // 사용 가능한 모든 악보 장 번호의 합집합 (서버 악보 + 로컬 캐시 악보)
  const allAvailableSheetChapters = new Set<number>([
    ...serverChapters,
    ...localSheetKeys,
  ]);

  // 3. 찬송가 목차 및 분류 데이터베이스 무결성 전수 검증
  const existingHymns = await new Promise<Hymn[]>((resolve, reject) => {
    const hymnTx = db.transaction(STORE_HYMNS, 'readonly');
    const hymnStore = hymnTx.objectStore(STORE_HYMNS);
    const req = hymnStore.getAll();
    req.onsuccess = () => resolve((req.result as Hymn[]) || []);
    req.onerror = () => reject(req.error);
  });

  const existingMap = new Map<number, Hymn>();
  const invalidHymnKeysToDelete: any[] = [];

  for (const h of existingHymns) {
    if (!h || typeof h.chapter !== 'number' || isNaN(h.chapter) || h.chapter < 1 || h.chapter > 558) {
      invalidHymnKeysToDelete.push(h?.chapter);
    } else {
      existingMap.set(h.chapter, h);
    }
  }

  // 4. 손상/누락된 찬송가 목차 및 악보 인덱스 복구 기록
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_HYMNS, 'readwrite');
    const store = tx.objectStore(STORE_HYMNS);

    // 비정상 레코드 제거
    for (const badKey of invalidHymnKeysToDelete) {
      if (badKey !== undefined) {
        store.delete(badKey);
        corruptedEntriesRemoved++;
      }
    }

    // 1장~558장 전곡 무결성 대조 및 복구
    for (const standard of TONGIL_HYMNS) {
      const prev = existingMap.get(standard.chapter);
      const shouldHaveSheet = allAvailableSheetChapters.has(standard.chapter);

      // 제목 누락 또는 손상 여부
      const isTitleCorrupted = !prev || !prev.title || typeof prev.title !== 'string' || prev.title.trim() === '';
      // 452장 이전 오기(소원) 여부
      const isOutdated452 = prev && typeof prev.title === 'string' && prev.title.includes('소원');
      // 주제 분류 누락 또는 배열 비정상 여부
      const areTopicsCorrupted = !prev || !Array.isArray(prev.topics) || prev.topics.length === 0;
      // 악보 인덱스(hasSheet) 불일치 여부
      const isSheetMismatch = !prev || prev.hasSheet !== shouldHaveSheet;

      if (isTitleCorrupted || isOutdated452 || areTopicsCorrupted || isSheetMismatch) {
        repairedHymnsCount++;

        const finalTitle = isTitleCorrupted || isOutdated452 ? standard.title : prev.title;
        const finalTopics = areTopicsCorrupted || isOutdated452
          ? classifyHymnTopics(standard.chapter)
          : prev.topics;

        const repairedHymn: Hymn = {
          chapter: standard.chapter,
          title: finalTitle,
          topics: finalTopics,
          hasSheet: shouldHaveSheet,
        };
        store.put(repairedHymn);
      }
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  const missingSheets: number[] = [];
  for (let i = 1; i <= 558; i++) {
    if (!allAvailableSheetChapters.has(i)) {
      missingSheets.push(i);
    }
  }

  const isHealthy = missingSheets.length === 0 && corruptedEntriesRemoved === 0;

  if (repairedHymnsCount > 0) {
    details.push(`총 ${repairedHymnsCount}곡의 목차·제목·악보 인덱스를 표준 통일찬송가 데이터로 정상 복구 완료`);
  } else {
    details.push(`1장~558장 통일찬송가 목차 및 제목 데이터가 100% 정상 무결 상태입니다.`);
  }

  if (allAvailableSheetChapters.size === 558) {
    details.push(`악보 인덱스 복구 완료: 1장부터 558장까지 전곡 악보가 누락 없이 완벽히 연결되었습니다.`);
  } else {
    details.push(`악보 인덱스 점검: 총 ${allAvailableSheetChapters.size}곡 악보 연결됨 (미등록: ${missingSheets.length}곡)`);
  }

  return {
    timestamp: new Date().toISOString(),
    totalHymnsChecked: 558,
    repairedHymnsCount,
    corruptedEntriesRemoved,
    serverSheetCount: serverChapters.length,
    localSheetCount: localSheetKeys.length,
    totalAvailableSheets: allAvailableSheetChapters.size,
    missingSheetChapters: missingSheets,
    isHealthy,
    details,
  };
}

