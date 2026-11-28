// Dedicated IndexedDB for Hymn MIDI Accompaniments
// Completely isolated from OldHymnalDB to protect existing hymn data

const MIDI_DB_NAME = 'HymnMidiDB';
const MIDI_DB_VERSION = 1;
const STORE_MIDIS = 'midis';

export interface MidiRecord {
  chapter: number;
  filename: string;
  data: ArrayBuffer;
  size: number;
  updatedAt: number;
}

function openMidiDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(MIDI_DB_NAME, MIDI_DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_MIDIS)) {
        db.createObjectStore(STORE_MIDIS, { keyPath: 'chapter' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Save a single MIDI file for a specific hymn chapter
 */
export async function saveMidiFile(
  chapter: number,
  filename: string,
  data: ArrayBuffer
): Promise<void> {
  const db = await openMidiDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MIDIS, 'readwrite');
    const store = tx.objectStore(STORE_MIDIS);
    const record: MidiRecord = {
      chapter,
      filename,
      data,
      size: data.byteLength,
      updatedAt: Date.now(),
    };
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  // Sync to server in background
  try {
    const base64 = arrayBufferToBase64(data);
    fetch('/api/midis/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ midis: [{ chapter, base64 }] }),
    }).catch(() => {});
  } catch {
    // ignore
  }
}

/**
 * Save multiple MIDI files in batch
 */
export async function saveMultipleMidiFiles(
  records: { chapter: number; filename: string; data: ArrayBuffer }[],
  onProgress?: (saved: number, total: number) => void
): Promise<number> {
  if (records.length === 0) return 0;
  const db = await openMidiDB();
  const chunkSize = 50;
  let savedCount = 0;

  for (let i = 0; i < records.length; i += chunkSize) {
    const chunk = records.slice(i, i + chunkSize);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MIDIS, 'readwrite');
      const store = tx.objectStore(STORE_MIDIS);
      for (const item of chunk) {
        const rec: MidiRecord = {
          chapter: item.chapter,
          filename: item.filename,
          data: item.data,
          size: item.data.byteLength,
          updatedAt: Date.now(),
        };
        store.put(rec);
      }
      tx.oncomplete = () => {
        savedCount += chunk.length;
        if (onProgress) onProgress(savedCount, records.length);
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    });

    // Also sync chunk to server in background
    try {
      const midisPayload = chunk.map((c) => ({
        chapter: c.chapter,
        base64: arrayBufferToBase64(c.data),
      }));
      fetch('/api/midis/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ midis: midisPayload }),
      }).catch(() => {});
    } catch {
      // ignore
    }
  }

  return savedCount;
}

/**
 * Get MIDI ArrayBuffer for a chapter
 */
export async function getMidiFile(chapter: number): Promise<ArrayBuffer | null> {
  // 1. Check local IndexedDB first
  try {
    const db = await openMidiDB();
    const local = await new Promise<ArrayBuffer | null>((resolve, reject) => {
      const tx = db.transaction(STORE_MIDIS, 'readonly');
      const store = tx.objectStore(STORE_MIDIS);
      const request = store.get(chapter);

      request.onsuccess = () => {
        const record = request.result as MidiRecord | undefined;
        if (record && record.data) {
          resolve(record.data);
        } else {
          resolve(null);
        }
      };
      request.onerror = () => reject(request.error);
    });

    if (local) return local;
  } catch (err) {
    console.warn(`Failed to read local MIDI for chapter ${chapter}:`, err);
  }

  // 2. Fetch from server if not found in local IndexedDB
  try {
    const res = await fetch(`/api/midis/${chapter}`);
    if (res.ok) {
      const buffer = await res.arrayBuffer();
      // Cache locally
      try {
        const db = await openMidiDB();
        const tx = db.transaction(STORE_MIDIS, 'readwrite');
        tx.objectStore(STORE_MIDIS).put({
          chapter,
          filename: `${String(chapter).padStart(3, '0')}.mid`,
          data: buffer,
          size: buffer.byteLength,
          updatedAt: Date.now(),
        });
      } catch {
        // ignore caching error
      }
      return buffer;
    }
  } catch {
    // ignore
  }

  return null;
}

/**
 * Check if a chapter has registered MIDI
 */
export async function hasMidi(chapter: number): Promise<boolean> {
  try {
    const midi = await getMidiFile(chapter);
    return midi !== null;
  } catch {
    return false;
  }
}

/**
 * Get all registered MIDI chapter numbers
 */
export async function getAllMidiChapters(): Promise<number[]> {
  let localKeys: number[] = [];
  try {
    const db = await openMidiDB();
    localKeys = await new Promise<number[]>((resolve, reject) => {
      const tx = db.transaction(STORE_MIDIS, 'readonly');
      const store = tx.objectStore(STORE_MIDIS);
      const request = store.getAllKeys();

      request.onsuccess = () => {
        const keys = (request.result as number[]) || [];
        resolve(keys);
      };
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.warn('Failed to get local MIDI chapters:', err);
    localKeys = [];
  }

  // Merge with server status
  try {
    const res = await fetch('/api/midis/status');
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

/**
 * Get summary of registered MIDI count
 */
export async function getMidiStatus(): Promise<{ totalMidis: number; chapters: number[] }> {
  const chapters = await getAllMidiChapters();
  return {
    totalMidis: chapters.length,
    chapters,
  };
}

/**
 * Clear all MIDI files (e.g., when replacing or resetting)
 */
export async function clearAllMidis(): Promise<void> {
  try {
    const db = await openMidiDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MIDIS, 'readwrite');
      const store = tx.objectStore(STORE_MIDIS);
      store.clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Failed to clear MIDI store:', err);
  }

  try {
    fetch('/api/midis', { method: 'DELETE' }).catch(() => {});
  } catch {
    // ignore
  }
}

/**
 * Sync local IndexedDB MIDIs to central server so other users / mobile devices can play them
 */
export async function syncLocalMidisToServer(
  onProgress?: (synced: number, total: number) => void
): Promise<number> {
  try {
    const db = await openMidiDB();
    const localKeys = await new Promise<number[]>((resolve) => {
      const tx = db.transaction(STORE_MIDIS, 'readonly');
      const req = tx.objectStore(STORE_MIDIS).getAllKeys();
      req.onsuccess = () => resolve((req.result as number[]) || []);
      req.onerror = () => resolve([]);
    });

    if (localKeys.length === 0) return 0;

    let serverChapters: number[] = [];
    try {
      const res = await fetch('/api/midis/status');
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.chapters)) {
          serverChapters = data.chapters;
        }
      }
    } catch {
      return 0;
    }

    const serverSet = new Set(serverChapters);
    const missingOnServer = localKeys.filter((k) => !serverSet.has(k));

    if (missingOnServer.length === 0) return 0;

    const batchSize = 30;
    let totalSynced = 0;

    for (let i = 0; i < missingOnServer.length; i += batchSize) {
      const chunk = missingOnServer.slice(i, i + batchSize);
      const midisPayload: { chapter: number; base64: string }[] = [];

      for (const ch of chunk) {
        const buffer = await new Promise<ArrayBuffer | null>((resolve) => {
          const tx = db.transaction(STORE_MIDIS, 'readonly');
          const store = tx.objectStore(STORE_MIDIS);
          const req = store.get(ch);
          req.onsuccess = () => {
            const rec = req.result as MidiRecord | undefined;
            resolve(rec ? rec.data : null);
          };
          req.onerror = () => resolve(null);
        });

        if (buffer) {
          midisPayload.push({
            chapter: ch,
            base64: arrayBufferToBase64(buffer),
          });
        }
      }

      if (midisPayload.length > 0) {
        await fetch('/api/midis/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ midis: midisPayload }),
        });
        totalSynced += midisPayload.length;
        if (onProgress) {
          onProgress(totalSynced, missingOnServer.length);
        }
      }
    }

    return totalSynced;
  } catch (err) {
    console.warn('Sync local MIDIs to server failed:', err);
    return 0;
  }
}
