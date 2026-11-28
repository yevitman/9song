import React, { useState, useEffect, useCallback } from 'react';
import { Hymn, ActiveScreen, SharedSelection } from './types';
import {
  getAllHymns,
  getAllSheetChapterKeys,
  applyTongilHymnIndex,
  syncLocalSheetsToServer,
} from './services/db';
import {
  getSelectedChapters,
  saveSelectedChapters,
  toggleChapterSelection,
  clearAllSelectedChapters,
  addChaptersToSelection,
} from './services/selectedHymns';
import {
  fetchSharedSelection,
  getCachedSharedSelection,
  setCachedSharedSelection,
} from './services/sharedSelection';
import { HomeScreen } from './components/HomeScreen';
import { ChapterListView } from './components/ChapterListView';
import { TopicListView } from './components/TopicListView';
import { DataRegistrationView } from './components/DataRegistrationView';
import { SheetViewer } from './components/SheetViewer';
import { FaithUnionNavButton } from './components/FaithUnionNavButton';
import { AdminPasswordModal, isAdminAuthenticated } from './components/AdminPasswordModal';
import { DEFAULT_THEME_ID } from './themeConfig';

export function App() {
  const [activeScreen, setActiveScreen] = useState<ActiveScreen>('home');
  const [hymns, setHymns] = useState<Hymn[]>([]);
  const [sheetCount, setSheetCount] = useState<number>(0);
  const [activeHymnForSheet, setActiveHymnForSheet] = useState<Hymn | null>(null);
  const [selectedTopicName, setSelectedTopicName] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [selectedChapters, setSelectedChapters] = useState<number[]>(() => {
    return getSelectedChapters();
  });
  const [sharedSelection, setSharedSelection] = useState<SharedSelection | null>(() => {
    return getCachedSharedSelection();
  });
  const [currentThemeId, setCurrentThemeId] = useState<string>(() => {
    return localStorage.getItem('hymn_bg_theme_solid') || DEFAULT_THEME_ID;
  });

  const handleToggleSelectChapter = (chapter: number) => {
    const updated = toggleChapterSelection(chapter);
    setSelectedChapters([...updated]);
  };

  const handleClearSelectedChapters = () => {
    clearAllSelectedChapters();
    setSelectedChapters([]);
  };

  const handleAddChaptersToSelection = (chapters: number[]) => {
    const updated = addChaptersToSelection(chapters);
    setSelectedChapters([...updated]);
  };

  const handleSelectTheme = (themeId: string) => {
    setCurrentThemeId(themeId);
    try {
      localStorage.setItem('hymn_bg_theme_solid', themeId);
    } catch {
      // LocalStorage fallback
    }
  };

  const handleUpdateSharedSelection = useCallback((selection: SharedSelection | null) => {
    setSharedSelection(selection);
    if (selection && selection.isActive && Array.isArray(selection.chapters) && selection.chapters.length > 0) {
      saveSelectedChapters(selection.chapters);
      setSelectedChapters([...selection.chapters]);
    }
  }, []);

  // Synchronize shared hymn selection from server across all devices
  useEffect(() => {
    let isMounted = true;
    let eventSource: EventSource | null = null;

    const refreshShared = async () => {
      try {
        const data = await fetchSharedSelection();
        if (isMounted) {
          setSharedSelection(data);
        }
      } catch {
        // offline or fallback
      }
    };

    refreshShared();

    // Connect to real-time SSE stream for instant updates on all devices
    try {
      if (typeof EventSource !== 'undefined') {
        eventSource = new EventSource('/api/shared-selection/stream');
        eventSource.onmessage = (event) => {
          if (!isMounted) return;
          try {
            const parsed = JSON.parse(event.data);
            if (parsed && parsed.success) {
              const sel =
                parsed.selection && parsed.selection.isActive && Array.isArray(parsed.selection.chapters) && parsed.selection.chapters.length > 0
                  ? parsed.selection
                  : null;
              setCachedSharedSelection(sel);
              setSharedSelection(sel);
            }
          } catch {
            // ignore parse error
          }
        };
      }
    } catch {
      // fallback to polling
    }

    // Check frequently (every 2.5 seconds) or when app tab/window becomes visible
    const interval = setInterval(refreshShared, 2500);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshShared();
      }
    };
    const handleCustomChange = (e: any) => {
      if (isMounted) {
        setSharedSelection(e.detail || null);
      }
    };

    window.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', refreshShared);
    window.addEventListener('pageshow', refreshShared);
    window.addEventListener('online', refreshShared);
    window.addEventListener('storage', refreshShared);
    window.addEventListener('shared-selection-change', handleCustomChange);

    return () => {
      isMounted = false;
      clearInterval(interval);
      if (eventSource) {
        eventSource.close();
      }
      window.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', refreshShared);
      window.removeEventListener('pageshow', refreshShared);
      window.removeEventListener('online', refreshShared);
      window.removeEventListener('storage', refreshShared);
      window.removeEventListener('shared-selection-change', handleCustomChange);
    };
  }, []);

  // Load database content
  const loadData = useCallback(async () => {
    try {
      // Ensure Tongil Hymns are loaded if DB is empty or needs init
      await applyTongilHymnIndex(false);

      // Fetch server sheet coverage to link server sheets
      let serverChapters: number[] = [];
      try {
        const statusRes = await fetch('/api/sheets/status');
        if (statusRes.ok) {
          const statusData = await statusRes.json();
          if (statusData && Array.isArray(statusData.chapters)) {
            serverChapters = statusData.chapters;
          }
        }
      } catch {
        // offline or fallback
      }

      const [storedHymns, sheetKeys] = await Promise.all([
        getAllHymns(),
        getAllSheetChapterKeys(),
      ]);

      const sheetSet = new Set([...sheetKeys, ...serverChapters]);
      const merged = storedHymns.map((h) => ({
        ...h,
        hasSheet: sheetSet.has(h.chapter),
      }));

      setHymns(merged);
      setSheetCount(sheetSet.size);

      // Background silent sync of local sheets to server
      syncLocalSheetsToServer().then((synced) => {
        if (synced > 0) {
          getAllSheetChapterKeys().then((keys) => {
            const updatedSet = new Set([...keys, ...serverChapters]);
            setHymns((prev) =>
              prev.map((h) => ({
                ...h,
                hasSheet: updatedSet.has(h.chapter),
              }))
            );
            setSheetCount(updatedSet.size);
          });
        }
      });
    } catch (err) {
      console.error('데이터베이스 로딩 오류:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-amber-50 via-sky-50 to-orange-50 font-sans">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-8 h-8 border-2 border-amber-300 border-t-amber-800 rounded-full animate-spin"></div>
          <span className="text-xs text-stone-600 font-medium">찬송가 불러오는 중...</span>
        </div>
      </div>
    );
  }

  // If a hymn score sheet is active, render SheetViewer
  if (activeHymnForSheet) {
    return (
      <SheetViewer
        hymn={activeHymnForSheet}
        onClose={() => setActiveHymnForSheet(null)}
        onGoToRegister={() => {
          setActiveHymnForSheet(null);
          setActiveScreen('register');
        }}
        onUpdated={loadData}
      />
    );
  }

  const handleOpenAdmin = () => {
    if (activeScreen === 'register') {
      setActiveScreen('home');
      return;
    }
    if (isAdminAuthenticated()) {
      setActiveScreen('register');
    } else {
      setIsAdminModalOpen(true);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-stone-50 font-sans">
      {/* Common Global Navigation Area: Always visible on all screens */}
      <FaithUnionNavButton
        variant="bar"
        onOpenAdmin={handleOpenAdmin}
        isCurrentAdmin={activeScreen === 'register'}
      />

      {/* Screen Router */}
      <div className="flex-1 flex flex-col">
        {activeScreen === 'home' && (
          <HomeScreen
            onNavigateToChapter={() => setActiveScreen('chapter')}
            onNavigateToTopic={(topicName?: string) => {
              setSelectedTopicName(topicName || null);
              setActiveScreen('topic');
            }}
            onNavigateToRegister={() => setActiveScreen('register')}
            onSelectHymn={(hymn) => setActiveHymnForSheet(hymn)}
            selectedChapters={selectedChapters}
            onToggleSelectChapter={handleToggleSelectChapter}
            onClearSelectedChapters={handleClearSelectedChapters}
            onAddChaptersToSelection={handleAddChaptersToSelection}
            totalHymns={hymns.length}
            totalSheets={sheetCount}
            hymns={hymns}
            currentThemeId={currentThemeId}
            sharedSelection={sharedSelection}
            onUpdateSharedSelection={handleUpdateSharedSelection}
          />
        )}

        {activeScreen === 'chapter' && (
          <ChapterListView
            hymns={hymns}
            selectedChapters={selectedChapters}
            onToggleSelectChapter={handleToggleSelectChapter}
            onSelectHymn={(hymn) => setActiveHymnForSheet(hymn)}
            onBack={() => setActiveScreen('home')}
            onUpdateHymns={loadData}
            onGoToRegister={() => setActiveScreen('register')}
            sharedSelection={sharedSelection}
            onUpdateSharedSelection={handleUpdateSharedSelection}
          />
        )}

        {activeScreen === 'topic' && (
          <TopicListView
            hymns={hymns}
            initialTopic={selectedTopicName}
            selectedChapters={selectedChapters}
            onToggleSelectChapter={handleToggleSelectChapter}
            onSelectHymn={(hymn) => setActiveHymnForSheet(hymn)}
            onBack={() => {
              setSelectedTopicName(null);
              setActiveScreen('home');
            }}
            onUpdateHymns={loadData}
            onGoToRegister={() => setActiveScreen('register')}
            sharedSelection={sharedSelection}
            onUpdateSharedSelection={handleUpdateSharedSelection}
          />
        )}

        {activeScreen === 'register' && (
          <DataRegistrationView
            hymns={hymns}
            sheetCount={sheetCount}
            onBack={() => setActiveScreen('home')}
            onDataUpdated={loadData}
            currentThemeId={currentThemeId}
            onSelectTheme={handleSelectTheme}
            sharedSelection={sharedSelection}
            onUpdateSharedSelection={handleUpdateSharedSelection}
            selectedChapters={selectedChapters}
          />
        )}
      </div>

      {/* Global Admin Password Modal */}
      <AdminPasswordModal
        isOpen={isAdminModalOpen}
        onClose={() => setIsAdminModalOpen(false)}
        onSuccess={() => {
          setIsAdminModalOpen(false);
          setActiveScreen('register');
        }}
        title="관리자 접속 (악보 배포·동기화)"
        description="관리자 비밀번호(3247)를 입력해 주세요."
      />
    </div>
  );
}

export default App;

