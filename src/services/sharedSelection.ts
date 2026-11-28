import { SharedSelection } from '../types';

const CACHE_KEY = 'cached_shared_selection_data';

// Read cached shared selection from localStorage (instant display)
export function getCachedSharedSelection(): SharedSelection | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.chapters)) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

// Save to cache and dispatch event
export function setCachedSharedSelection(selection: SharedSelection | null): void {
  try {
    if (selection) {
      localStorage.setItem(CACHE_KEY, JSON.stringify(selection));
      localStorage.setItem('shared_selection_sync_ts', String(Date.now()));
    } else {
      localStorage.removeItem(CACHE_KEY);
      localStorage.setItem('shared_selection_sync_ts', String(Date.now()));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('shared-selection-change', { detail: selection }));
    }
  } catch {
    // ignore
  }
}

// Fetch shared selection from server with cache-busting
export async function fetchSharedSelection(): Promise<SharedSelection | null> {
  try {
    const res = await fetch(`/api/shared-selection?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });
    if (!res.ok) {
      return getCachedSharedSelection();
    }
    const data = await res.json();
    if (data.success && data.selection && data.selection.isActive) {
      setCachedSharedSelection(data.selection);
      return data.selection;
    } else {
      setCachedSharedSelection(null);
      return null;
    }
  } catch (err) {
    console.warn('서버에서 공유 찬송가를 가져오는 중 오류 발생 (캐시 사용):', err);
    return getCachedSharedSelection();
  }
}

// Save or update shared selection on server
export async function saveSharedSelectionToServer(params: {
  title: string;
  chapters: number[];
  notice?: string;
  isActive?: boolean;
  updatedBy?: string;
}): Promise<SharedSelection> {
  const payload = {
    title: params.title.trim() || '예배 찬송',
    chapters: params.chapters,
    notice: params.notice?.trim() || '',
    isActive: params.isActive !== false,
    updatedBy: params.updatedBy?.trim() || '관리자',
  };

  const res = await fetch('/api/shared-selection', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error('서버 저장 실패');
  }

  const data = await res.json();
  if (!data.success || !data.selection) {
    throw new Error(data.error || '공유 찬송가 저장에 실패했습니다.');
  }

  setCachedSharedSelection(data.selection);
  return data.selection;
}

// Delete shared selection from server
export async function deleteSharedSelectionFromServer(): Promise<boolean> {
  // Clear local cache immediately
  setCachedSharedSelection(null);
  let success = false;

  try {
    const res = await fetch(`/api/shared-selection?_t=${Date.now()}`, {
      method: 'DELETE',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });
    if (res.ok) {
      success = true;
    }
  } catch (err) {
    console.warn('DELETE /api/shared-selection failed, trying fallback unshare POST:', err);
  }

  // Also call fallback POST to guarantee unshare even on mobile proxies that block DELETE
  try {
    const fallbackRes = await fetch(`/api/shared-selection/unshare?_t=${Date.now()}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });
    if (fallbackRes.ok) {
      success = true;
    }
  } catch (err) {
    console.warn('Fallback unshare POST failed:', err);
  }

  // Ensure local cache and state are always cleared
  setCachedSharedSelection(null);
  return success;
}
