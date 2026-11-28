import React, { useMemo, useState, useEffect } from 'react';
import {
  BookOpen,
  Bookmark,
  ShieldCheck,
  ChevronRight,
  CheckSquare,
  CheckCircle2,
  X,
  Users,
  Share2,
  Megaphone,
  Plus,
} from 'lucide-react';
import { Hymn, SharedSelection } from '../types';
import { getTongilHymnTitle } from '../data/tongilHymns';
import { AdminPasswordModal, isAdminAuthenticated } from './AdminPasswordModal';
import { ShareSelectionModal } from './ShareSelectionModal';
import { getThemeById } from '../themeConfig';
import {
  saveSharedSelectionToServer,
  deleteSharedSelectionFromServer,
} from '../services/sharedSelection';

interface HomeScreenProps {
  onNavigateToChapter: () => void;
  onNavigateToTopic: (topicName?: string) => void;
  onNavigateToRegister: () => void;
  onSelectHymn: (hymn: Hymn) => void;
  selectedChapters: number[];
  onToggleSelectChapter: (chapter: number) => void;
  onClearSelectedChapters: () => void;
  onAddChaptersToSelection?: (chapters: number[]) => void;
  totalHymns: number;
  totalSheets: number;
  hymns?: Hymn[];
  currentThemeId: string;
  sharedSelection?: SharedSelection | null;
  onUpdateSharedSelection?: (selection: SharedSelection | null) => void;
}

// 12개 주제 목록: 4개씩 3열 (Row 1: 4개, Row 2: 4개, Row 3: 4개)
const TOPIC_NAMES_LIST: string[] = [
  // Row 1 - 4개
  '하나님 찬양',
  '예수 그리스도',
  '성탄',
  '십자가·속죄',
  // Row 2 - 4개
  '부활',
  '성령',
  '기도',
  '전도·선교',
  // Row 3 - 4개
  '천국·영생',
  '위로·평안',
  '헌신·성화',
  '감사',
];

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onNavigateToChapter,
  onNavigateToTopic,
  onNavigateToRegister,
  onSelectHymn,
  selectedChapters = [],
  onToggleSelectChapter,
  onClearSelectedChapters,
  onAddChaptersToSelection,
  hymns = [],
  currentThemeId,
  sharedSelection = null,
  onUpdateSharedSelection,
}) => {
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [adminModalMode, setAdminModalMode] = useState<'register' | 'share' | 'direct_share' | 'unshare'>('register');
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(() => isAdminAuthenticated());
  const [isDirectSharing, setIsDirectSharing] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  useEffect(() => {
    setIsAdmin(isAdminAuthenticated());
    const handleAuthChange = () => setIsAdmin(isAdminAuthenticated());
    window.addEventListener('admin-auth-change', handleAuthChange);
    return () => window.removeEventListener('admin-auth-change', handleAuthChange);
  }, []);

  const currentTheme = getThemeById(currentThemeId);

  // 선택한 찬송가 목록 계산 (선택 순서 유지, DB 로딩 전에도 즉시 표시)
  const selectedHymns = useMemo(() => {
    if (!selectedChapters || selectedChapters.length === 0) {
      return [];
    }
    const hymnMap = new Map<number, Hymn>();
    if (Array.isArray(hymns)) {
      for (const h of hymns) {
        hymnMap.set(Number(h.chapter), h);
      }
    }
    return selectedChapters
      .map((chRaw) => {
        const ch = Number(chRaw);
        const existing = hymnMap.get(ch);
        if (existing) return existing;
        const title = getTongilHymnTitle(ch) || `${ch}장`;
        return {
          chapter: ch,
          title,
          hasSheet: true,
          topics: [],
        } as Hymn;
      })
      .filter((h): h is Hymn => Boolean(h && h.chapter > 0));
  }, [hymns, selectedChapters]);

  // 관리자가 모든 사용자에게 공유한 찬송가 목록 (DB 로딩 전에도 실시간 즉시 표시)
  const sharedHymns = useMemo(() => {
    if (
      !sharedSelection ||
      !sharedSelection.isActive ||
      !Array.isArray(sharedSelection.chapters) ||
      sharedSelection.chapters.length === 0
    ) {
      return [];
    }
    const hymnMap = new Map<number, Hymn>();
    if (Array.isArray(hymns)) {
      for (const h of hymns) {
        hymnMap.set(Number(h.chapter), h);
      }
    }
    return sharedSelection.chapters
      .map((chRaw) => {
        const ch = Number(chRaw);
        const existing = hymnMap.get(ch);
        if (existing) return existing;
        const title = getTongilHymnTitle(ch) || `${ch}장`;
        return {
          chapter: ch,
          title,
          hasSheet: true,
          topics: [],
        } as Hymn;
      })
      .filter((h): h is Hymn => Boolean(h && h.chapter > 0));
  }, [hymns, sharedSelection]);

  // 현재 선택한 찬송가 목록과 서버 전체 공유 목록이 동일한지 여부
  const isSameAsShared = useMemo(() => {
    if (sharedHymns.length === 0 || selectedHymns.length === 0) return false;
    if (sharedHymns.length !== selectedHymns.length) return false;
    return selectedHymns.every((h, idx) => h.chapter === sharedHymns[idx]?.chapter);
  }, [sharedHymns, selectedHymns]);

  // 각 주제별 등록된 곡 수 계산
  const topicCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const name of TOPIC_NAMES_LIST) {
      counts[name] = 0;
    }
    if (hymns && hymns.length > 0) {
      for (const h of hymns) {
        if (Array.isArray(h.topics)) {
          for (const t of h.topics) {
            if (counts[t] !== undefined) {
              counts[t]++;
            }
          }
        }
      }
    }
    return counts;
  }, [hymns]);

  const executeDirectShareSelected = async () => {
    if (!selectedChapters || selectedChapters.length === 0) return;
    try {
      setIsDirectSharing(true);
      const saved = await saveSharedSelectionToServer({
        title: sharedSelection?.title || '선택한 찬송가',
        chapters: selectedChapters,
        notice: sharedSelection?.notice || '',
        isActive: true,
        updatedBy: '관리자',
      });
      if (onUpdateSharedSelection) {
        onUpdateSharedSelection(saved);
      }
      setShareFeedback(`총 ${selectedChapters.length}곡이 모든 교인 앱에 전체 공유되었습니다!`);
      setTimeout(() => setShareFeedback(null), 4000);
    } catch (err) {
      console.error('전체 공유 오류:', err);
      setShareFeedback('전체 공유 중 오류가 발생했습니다. 다시 시도해 주세요.');
      setTimeout(() => setShareFeedback(null), 4000);
    } finally {
      setIsDirectSharing(false);
    }
  };

  const handleDirectShareSelectedClick = () => {
    if (isAdminAuthenticated()) {
      executeDirectShareSelected();
    } else {
      setAdminModalMode('direct_share');
      setIsAdminModalOpen(true);
    }
  };

  const handleAdminRegisterClick = () => {
    setAdminModalMode('register');
    if (isAdminAuthenticated()) {
      onNavigateToRegister();
    } else {
      setIsAdminModalOpen(true);
    }
  };

  const handleOpenShareModal = () => {
    if (isAdminAuthenticated()) {
      setIsShareModalOpen(true);
    } else {
      setAdminModalMode('share');
      setIsAdminModalOpen(true);
    }
  };

  const handleUnshareClick = async () => {
    if (isAdminAuthenticated()) {
      await deleteSharedSelectionFromServer();
      if (onUpdateSharedSelection) {
        onUpdateSharedSelection(null);
      }
      setShareFeedback('전체 교인 앱 공유가 해제되었습니다.');
      setTimeout(() => setShareFeedback(null), 3000);
    } else {
      setAdminModalMode('unshare');
      setIsAdminModalOpen(true);
    }
  };

  const handleClearAllSelectedClick = async () => {
    onClearSelectedChapters();
    if (isAdminAuthenticated() && sharedHymns.length > 0 && isSameAsShared) {
      await deleteSharedSelectionFromServer();
      if (onUpdateSharedSelection) {
        onUpdateSharedSelection(null);
      }
    }
  };

  const handleAdminSuccess = async () => {
    setIsAdmin(true);
    setIsAdminModalOpen(false);
    if (adminModalMode === 'register') {
      onNavigateToRegister();
    } else if (adminModalMode === 'direct_share') {
      await executeDirectShareSelected();
    } else if (adminModalMode === 'unshare') {
      await deleteSharedSelectionFromServer();
      if (onUpdateSharedSelection) {
        onUpdateSharedSelection(null);
      }
      setShareFeedback('전체 교인 앱 공유가 해제되었습니다.');
      setTimeout(() => setShareFeedback(null), 3000);
    } else {
      setIsShareModalOpen(true);
    }
  };

  return (
    <div
      className={`relative flex flex-col min-h-screen ${currentTheme.bgClass} w-full max-w-lg sm:max-w-2xl md:max-w-3xl lg:max-w-4xl mx-auto px-3 sm:px-5 md:px-7 py-3 sm:py-5 md:py-7 overflow-hidden transition-colors duration-300`}
      style={{ backgroundColor: currentTheme.colorCode }}
    >
      {/* Top Brand Header */}
      <header className="relative text-center pt-1 pb-0.5 sm:pt-3 sm:pb-1">
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-stone-900 tracking-tight drop-shadow-xs">
          구찬송가
        </h1>
      </header>

      {/* Main Navigation */}
      <main className="relative space-y-2.5 sm:space-y-3.5 md:space-y-4 mt-2.5 sm:mt-4 w-full">
        {/* 1. 교인 일반사용자 앱에 표시되는 전체 공유 찬송가 모달/카드 (관리자가 공유한 찬송가) */}
        {sharedHymns.length > 0 && !isSameAsShared && (
          <section
            id="section-shared-hymns"
            className="w-full bg-white/95 backdrop-blur-xs border-2 border-amber-400/90 rounded-2xl p-3 sm:p-4 md:p-5 shadow-md space-y-2 sm:space-y-2.5 animate-in fade-in duration-200"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2 sm:space-x-2.5 min-w-0 flex-1">
                <div className="w-7 h-7 sm:w-8 sm:h-8 md:w-9 md:h-9 rounded-xl bg-amber-800 text-white flex items-center justify-center shadow-xs shrink-0">
                  <CheckSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 md:w-5 md:h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base md:text-lg font-bold text-stone-900 leading-tight truncate">
                    {sharedSelection?.title && sharedSelection.title !== '이번 주 예배 찬송'
                      ? sharedSelection.title
                      : '선택한 찬송가'}
                  </h2>
                  <div className="flex items-center space-x-1.5 mt-0.5">
                    <span className="text-[0.72rem] sm:text-xs font-semibold font-mono text-amber-800 whitespace-nowrap">
                      총 {sharedHymns.length}곡 선택됨
                    </span>
                    <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[0.65rem] sm:text-xs font-bold whitespace-nowrap shrink-0">
                      <Users className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                      <span>전체 공유</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Direct Manage & Unshare buttons */}
              <div className="flex items-center space-x-1 sm:space-x-1.5 shrink-0">
                <button
                  type="button"
                  id="btn-edit-shared-hymns"
                  onClick={handleOpenShareModal}
                  className="text-xs font-bold text-amber-900 hover:text-amber-950 bg-amber-100/90 hover:bg-amber-200/90 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg transition-colors border border-amber-300/80 flex items-center space-x-1 cursor-pointer whitespace-nowrap active:scale-95"
                  title="공유 찬송가 선택 및 변경"
                >
                  <Share2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-800" />
                  <span>변경</span>
                </button>
                <button
                  type="button"
                  id="btn-unshare-shared-hymns-card"
                  onClick={handleUnshareClick}
                  className="text-xs font-medium text-stone-400 hover:text-rose-600 px-2 py-1 rounded-md hover:bg-rose-50 transition-colors cursor-pointer whitespace-nowrap"
                  title="전체 공유 해제"
                >
                  전체 해제
                </button>
              </div>
            </div>

            <p className="text-[0.72rem] sm:text-xs text-stone-500">
              터치하시면 악보와 반주가 바로 열립니다.
            </p>

            {/* Notice if any */}
            {sharedSelection?.notice && (
              <div className="flex items-start space-x-2 px-3 py-2 bg-amber-100/70 border border-amber-200/90 rounded-xl text-xs sm:text-sm text-amber-950 leading-relaxed font-medium">
                <Megaphone className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-800 shrink-0 mt-0.5" />
                <span>{sharedSelection.notice}</span>
              </div>
            )}

            {/* List of shared songs */}
            <div className="divide-y divide-stone-100 bg-stone-50/90 rounded-xl border border-stone-200/90 overflow-hidden max-h-60 sm:max-h-72 overflow-y-auto">
              {sharedHymns.map((hymn) => (
                <div
                  key={`shared-${hymn.chapter}`}
                  onClick={() => onSelectHymn(hymn)}
                  className="flex items-center justify-between px-3 py-2 sm:py-2.5 md:py-3 hover:bg-amber-50/80 active:bg-amber-100/80 transition-colors group cursor-pointer"
                >
                  <div className="flex-1 flex items-center space-x-2.5 text-left min-w-0">
                    <span className="w-11 sm:w-13 font-mono text-xs sm:text-sm font-bold text-amber-800 shrink-0 text-right">
                      {hymn.chapter}장
                    </span>
                    <span className="text-sm sm:text-base font-semibold text-stone-900 truncate group-hover:text-amber-950 transition-colors">
                      {hymn.title}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 text-stone-300 group-hover:text-amber-700 shrink-0 ml-1" />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 2. 선택한 찬송가 목록 (전체 공유 버튼 상시 제공) */}
        {selectedHymns.length > 0 ? (
          <section
            id="section-selected-hymns"
            className="w-full bg-white/95 backdrop-blur-xs border-2 border-amber-400/90 rounded-2xl p-3 sm:p-4 md:p-5 shadow-sm space-y-2 sm:space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2 sm:space-x-2.5 min-w-0 flex-1">
                <div className="w-7 h-7 sm:w-8 sm:h-8 md:w-9 md:h-9 rounded-xl bg-amber-800 text-white flex items-center justify-center shadow-xs shrink-0">
                  <CheckSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 md:w-5 md:h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base md:text-lg font-bold text-stone-900 leading-tight whitespace-nowrap">
                    선택한 찬송가
                  </h2>
                  <div className="flex items-center space-x-1.5 mt-0.5">
                    <span className="text-[0.72rem] sm:text-xs text-amber-800 font-semibold font-mono whitespace-nowrap">
                      총 {selectedHymns.length}곡 선택됨
                    </span>
                    {isSameAsShared && (
                      <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[0.65rem] sm:text-xs font-bold whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                        <span>전체 공유중</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center space-x-1 sm:space-x-1.5 shrink-0">
                <button
                  type="button"
                  id="btn-share-my-selected-hymns"
                  onClick={handleDirectShareSelectedClick}
                  disabled={isDirectSharing}
                  className="text-xs font-bold text-white bg-amber-800 hover:bg-amber-900 px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-lg shadow-2xs transition-all flex items-center space-x-1 cursor-pointer active:scale-95 whitespace-nowrap disabled:opacity-50"
                  title="현재 선택한 곡들을 모든 교인 앱에 즉시 전체 공유"
                >
                  <Share2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span>{isDirectSharing ? '공유 중...' : '전체 공유'}</span>
                </button>

                <button
                  type="button"
                  id="btn-clear-selected-hymns"
                  onClick={handleClearAllSelectedClick}
                  className="text-xs font-medium text-stone-500 hover:text-rose-600 px-2 py-1 rounded-md hover:bg-rose-50 transition-colors cursor-pointer whitespace-nowrap"
                  title="선택한 찬송가 전체 해제"
                >
                  전체 해제
                </button>
              </div>
            </div>

            {shareFeedback && (
              <div className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-bold animate-in fade-in duration-150">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{shareFeedback}</span>
              </div>
            )}

            <p className="text-[0.72rem] sm:text-xs text-stone-500">
              터치하시면 악보와 반주가 바로 열립니다.
            </p>

            {/* List of selected songs */}
            <div className="divide-y divide-stone-100 bg-stone-50/90 rounded-xl border border-stone-200/90 overflow-hidden max-h-60 sm:max-h-72 overflow-y-auto">
              {selectedHymns.map((hymn) => (
                <div
                  key={hymn.chapter}
                  className="flex items-center justify-between px-3 py-2 sm:py-2.5 md:py-3 hover:bg-amber-50/80 active:bg-amber-100/80 transition-colors group"
                >
                  <button
                    type="button"
                    id={`btn-selected-hymn-${hymn.chapter}`}
                    onClick={() => onSelectHymn(hymn)}
                    className="flex-1 flex items-center space-x-2.5 text-left min-w-0 cursor-pointer"
                  >
                    <span className="w-11 sm:w-13 font-mono text-xs sm:text-sm font-bold text-amber-800 shrink-0 text-right">
                      {hymn.chapter}장
                    </span>
                    <span className="text-sm sm:text-base font-semibold text-stone-900 truncate group-hover:text-amber-950 transition-colors">
                      {hymn.title}
                    </span>
                  </button>

                  <button
                    type="button"
                    id={`btn-remove-selected-${hymn.chapter}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSelectChapter(hymn.chapter);
                    }}
                    className="p-1 sm:p-1.5 ml-1 text-stone-300 hover:text-rose-600 hover:bg-white rounded-lg transition-colors cursor-pointer"
                    title="선택 목록에서 제거"
                    aria-label={`${hymn.chapter}장 선택 해제`}
                  >
                    <X className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Bottom Prominent Full-Share Action Bar */}
            <div className="pt-0.5 flex items-center gap-2">
              <button
                type="button"
                id="btn-bottom-direct-share-selected"
                onClick={handleDirectShareSelectedClick}
                disabled={isDirectSharing}
                className={`flex-1 py-2 sm:py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer active:scale-98 whitespace-nowrap ${
                  isSameAsShared
                    ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    : 'bg-amber-800 hover:bg-amber-900 text-white'
                }`}
              >
                <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>
                  {isDirectSharing
                    ? '전체 교인 앱에 공유 중...'
                    : isSameAsShared
                    ? `현재 전체 공유 중 (${selectedHymns.length}곡 다시 올리기)`
                    : `선택한 찬송가 전체 공유 올리기 (${selectedHymns.length}곡)`}
                </span>
              </button>

              {isSameAsShared && (
                <button
                  type="button"
                  id="btn-bottom-unshare-selected"
                  onClick={handleUnshareClick}
                  className="py-2 sm:py-2.5 px-3 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  공유 해제
                </button>
              )}
            </div>
          </section>
        ) : sharedHymns.length === 0 ? (
          <div className="w-full bg-white/75 backdrop-blur-xs border border-dashed border-stone-300/90 rounded-2xl p-2.5 sm:p-3.5 text-center">
            <div className="flex items-center justify-center space-x-1.5 text-stone-600 mb-0.5">
              <CheckSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-700" />
              <span className="text-xs sm:text-sm font-bold">선택한 찬송가 (0곡)</span>
            </div>
            <p className="text-[0.72rem] sm:text-xs text-stone-500">
              장별 찬송가 목록에서 원하시는 곡을 체크(선택)하시면 여기에 모아서 표시됩니다.
            </p>
          </div>
        ) : null}

        {/* 3. 장별 찬송가 */}
        <button
          id="btn-nav-chapter"
          onClick={onNavigateToChapter}
          className="w-full bg-white/95 backdrop-blur-xs hover:bg-white active:scale-[0.99] border border-amber-200/80 hover:border-amber-400/80 rounded-2xl p-3 sm:p-4 md:p-5 shadow-xs hover:shadow-md transition-all flex items-center justify-between text-left group"
        >
          <div className="flex items-center space-x-3 sm:space-x-4">
            <div className="w-10 h-10 sm:w-12 sm:h-12 md:w-14 md:h-14 rounded-xl bg-gradient-to-br from-amber-500 to-amber-700 text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform shrink-0">
              <BookOpen className="w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7" />
            </div>
            <div>
              <div className="text-base sm:text-lg md:text-xl font-bold text-stone-900 group-hover:text-amber-900 transition-colors">
                장별 찬송가
              </div>
              <div className="text-xs sm:text-sm text-stone-500 mt-0.5">
                1장부터 558장까지 순서대로 찾기
              </div>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6 text-stone-400 group-hover:text-amber-600 group-hover:translate-x-0.5 transition-all" />
        </button>

        {/* 4. 주제별 찬송가 */}
        <div className="w-full bg-white/95 backdrop-blur-xs border border-emerald-200/80 rounded-2xl p-3 sm:p-4 md:p-5 shadow-xs space-y-2.5 sm:space-y-3">
          <div className="flex items-center justify-between px-0.5">
            <div className="flex items-center space-x-2.5 sm:space-x-3">
              <div className="w-8 h-8 sm:w-9 sm:h-9 md:w-11 md:h-11 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center shadow-xs shrink-0">
                <Bookmark className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div>
                <div className="text-sm sm:text-base md:text-lg font-bold text-stone-900 leading-tight">
                  주제별 찬송가
                </div>
                <div className="text-[0.72rem] sm:text-xs md:text-sm text-stone-500">
                  12개 주제 (터치 시 해당 찬송가로 바로 이동)
                </div>
              </div>
            </div>
          </div>

          {/* 12개 분류 주제 4개씩 3열 배열 */}
          <div className="grid grid-cols-4 gap-1.5 sm:gap-2 md:gap-2.5">
            {TOPIC_NAMES_LIST.map((name) => {
              const count = topicCounts[name] || 0;
              return (
                <button
                  key={name}
                  id={`topic-tile-${name}`}
                  onClick={() => onNavigateToTopic(name)}
                  className="flex flex-col items-center justify-center py-1.5 sm:py-2 md:py-2.5 px-1 rounded-lg sm:rounded-xl border border-emerald-100/90 bg-emerald-50/50 hover:bg-emerald-100/70 hover:border-emerald-300 active:scale-95 transition-all text-center min-h-[2.6rem] sm:min-h-[3.1rem] md:min-h-[3.6rem] group"
                >
                  <span className="text-[0.72rem] sm:text-xs md:text-sm font-semibold text-emerald-950 leading-tight break-keep group-hover:text-emerald-900">
                    {name}
                  </span>
                  <span className="text-[0.62rem] sm:text-[0.7rem] md:text-xs font-mono font-medium text-emerald-700/80 leading-none mt-0.5">
                    {count}곡
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </main>

      {/* Footer Admin Entry Point */}
      <footer className="relative mt-auto pt-6 pb-4 text-center flex flex-col items-center">
        <button
          type="button"
          id="btn-footer-admin-register"
          onClick={handleAdminRegisterClick}
          className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold text-stone-700 bg-stone-100 hover:bg-stone-200 border border-stone-300 shadow-2xs transition-all cursor-pointer active:scale-95"
          title="관리자 전용 설정 및 자료 관리 (비밀번호: 3247)"
        >
          <ShieldCheck className="w-4 h-4 text-amber-800 shrink-0" />
          <span>관리자 설정 (악보 배포·동기화 / 비번 3247)</span>
        </button>
      </footer>

      {/* Admin Password Modal */}
      <AdminPasswordModal
        isOpen={isAdminModalOpen}
        onClose={() => setIsAdminModalOpen(false)}
        onSuccess={handleAdminSuccess}
        title={
          adminModalMode === 'share' || adminModalMode === 'direct_share'
            ? '찬송가 전체 공유 관리자 인증'
            : '관리자 설정 및 자료 관리'
        }
        description="관리자 비밀번호(3247)를 입력해 주세요."
      />

      {/* Share Selection Modal */}
      <ShareSelectionModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        hymns={hymns}
        initialChapters={selectedChapters}
        currentSharedSelection={sharedSelection}
        onSharedSuccess={(saved) => {
          if (onUpdateSharedSelection) {
            onUpdateSharedSelection(saved);
          }
        }}
      />
    </div>
  );
};
