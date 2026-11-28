// Selection state management for Hymns
// Persisted in localStorage so selected songs remain across app reloads

const STORAGE_KEY = 'selected_hymn_chapters';

export function getSelectedChapters(): number[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((n) => typeof n === 'number' && !isNaN(n));
    }
  } catch (err) {
    console.warn('Failed to parse selected hymns from localStorage:', err);
  }
  return [];
}

export function saveSelectedChapters(chapters: number[]): void {
  try {
    // Deduplicate and keep order
    const unique = Array.from(new Set(chapters));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(unique));
  } catch (err) {
    console.warn('Failed to save selected hymns to localStorage:', err);
  }
}

export function toggleChapterSelection(chapter: number): number[] {
  const current = getSelectedChapters();
  const index = current.indexOf(chapter);
  let updated: number[];
  if (index >= 0) {
    updated = current.filter((c) => c !== chapter);
  } else {
    updated = [...current, chapter];
  }
  saveSelectedChapters(updated);
  return updated;
}

export function clearAllSelectedChapters(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function addChaptersToSelection(chapters: number[]): number[] {
  const current = getSelectedChapters();
  const merged = Array.from(new Set([...current, ...chapters]));
  saveSelectedChapters(merged);
  return merged;
}

