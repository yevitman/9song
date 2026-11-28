import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  Search,
  X,
  Settings,
  CloudUpload,
  CheckCircle2,
  Circle,
  Users,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { Hymn, SharedSelection } from '../types';
import { SingleSheetUploadModal } from './SingleSheetUploadModal';
import { AdminPasswordModal, isAdminAuthenticated } from './AdminPasswordModal';
import { ShareSelectionModal } from './ShareSelectionModal';
import { saveSharedSelectionToServer } from '../services/sharedSelection';

interface ChapterListViewProps {
  hymns: Hymn[];
  selectedChapters: number[];
  onToggleSelectChapter: (chapter: number) => void;
  onSelectHymn: (hymn: Hymn) => void;
  onBack: () => void;
  onUpdateHymns: () => void;
  onGoToRegister: () => void;
  sharedSelection?: SharedSelection | null;
  onUpdateSharedSelection?: (selection: SharedSelection | null) => void;
}

export const ChapterListView: React.FC<ChapterListViewProps> = ({
  hymns = [],
  selectedChapters = [],
  onToggleSelectChapter,
  onSelectHymn,
  onBack,
  onUpdateHymns,
  onGoToRegister,
  sharedSelection = null,
  onUpdateSharedSelection,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showOnlySelected, setShowOnlySelected] = useState(false);
  const [showOnlyShared, setShowOnlyShared] = useState(false);
  const [selectedHymnForEdit, setSelectedHymnForEdit] = useState<Hymn | null>(null);
  const [isAdmin, setIsAdmin] = useState(() => isAdminAuthenticated());
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [pendingAction, setPendingAction] = useState<'edit' | 'register' | 'share' | 'direct_share'>('edit');
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isDirectSharing, setIsDirectSharing] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);

  useEffect(() => {
    const handleAuthChange = () => setIsAdmin(isAdminAuthenticated());
    window.addEventListener('admin-auth-change', handleAuthChange);
    return () => window.removeEventListener('admin-auth-change', handleAuthChange);
  }, []);

  const sharedChaptersSet = useMemo(() => {
    if (!sharedSelection || !sharedSelection.isActive || !Array.isArray(sharedSelection.chapters)) {
      return new Set<number>();
    }
    return new Set<number>(sharedSelection.chapters);
  }, [sharedSelection]);

  // If shared selection was unshared while viewing shared songs, return to full list
  useEffect(() => {
    if (sharedChaptersSet.size === 0 && showOnlyShared) {
      setShowOnlyShared(false);
    }
  }, [sharedChaptersSet.size, showOnlyShared]);

  const executeDirectShare = async () => {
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
      setShareToast(`선택한 ${selectedChapters.length}곡이 모든 교인 앱에 전체 공유되었습니다!`);
      setTimeout(() => setShareToast(null), 3500);
    } catch (err) {
      console.error('전체 공유 실패:', err);
      setShareToast('전체 공유 중 오류가 발생했습니다.');
      setTimeout(() => setShareToast(null), 3500);
    } finally {
      setIsDirectSharing(false);
    }
  };

  const handleDirectShareClick = () => {
    if (isAdminAuthenticated()) {
      executeDirectShare();
    } else {
      setPendingAction('direct_share');
      setShowAdminModal(true);
    }
  };

  const handleEditClick = (hymn: Hymn) => {
    if (isAdminAuthenticated()) {
      setIsAdmin(true);
      setSelectedHymnForEdit(hymn);
    } else {
      setSelectedHymnForEdit(hymn);
      setPendingAction('edit');
      setShowAdminModal(true);
    }
  };

  const handleGoToRegisterClick = () => {
    if (isAdminAuthenticated()) {
      onGoToRegister();
    } else {
      setPendingAction('register');
      setShowAdminModal(true);
    }
  };

  const handleAdminSuccess = async () => {
    setIsAdmin(true);
    setShowAdminModal(false);
    if (pendingAction === 'edit' && selectedHymnForEdit) {
      // modal opens with hymn
    } else if (pendingAction === 'register') {
      onGoToRegister();
    } else if (pendingAction === 'direct_share') {
      await executeDirectShare();
    } else if (pendingAction === 'share') {
      setIsShareModalOpen(true);
    }
  };

  const handleOpenShare = () => {
    if (isAdminAuthenticated()) {
      setIsShareModalOpen(true);
    } else {
      setPendingAction('share');
      setShowAdminModal(true);
    }
  };

  // Filtered hymns based on search, showOnlySelected, and showOnlyShared
  const filteredHymns = useMemo(() => {
    let list = hymns || [];
    if (showOnlySelected) {
      const selectedSet = new Set(selectedChapters || []);
      list = list.filter((h) => selectedSet.has(h.chapter));
    }
    if (showOnlyShared) {
      list = list.filter((h) => sharedChaptersSet.has(h.chapter));
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;

    return list.filter((h) => {
      const titleMatch = (h.title || '').toLowerCase().includes(q);
      const chapterMatch = (h.chapter || '').toString() === q || `${h.chapter}장`.includes(q);
      return titleMatch || chapterMatch;
    });
  }, [hymns, searchQuery, showOnlySelected, showOnlyShared, selectedChapters, sharedChaptersSet]);

  const selectedCount = (selectedChapters || []).length;
  const sharedCount = sharedChaptersSet.size;

  return (
    <div className="flex flex-col min-h-screen bg-white w-full max-w-lg sm:max-w-2xl md:max-w-3xl lg:max-w-4xl mx-auto">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-stone-200 px-3 sm:px-5 pt-2.5 sm:pt-3.5 pb-2.5 sm:pb-3">
        <div className="flex items-center justify-between mb-2 sm:mb-2.5 gap-1.5">
          <button
            id="btn-back-from-chapter"
            onClick={onBack}
            className="flex items-center space-x-1 py-1 sm:py-1.5 pr-2 text-stone-600 hover:text-stone-900 transition-colors cursor-pointer shrink-0"
            aria-label="홈으로 돌아가기"
          >
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="text-xs sm:text-sm font-medium">처음으로</span>
          </button>
          <h1 className="text-sm sm:text-base md:text-lg font-bold text-stone-900 shrink-0">장별 찬송가</h1>
          
          <div className="flex items-center space-x-1 sm:space-x-1.5 shrink-0">
            {sharedCount > 0 && (
              <button
                type="button"
                id="btn-filter-shared-only"
                onClick={() => {
                  setShowOnlyShared(!showOnlyShared);
                  if (!showOnlyShared) setShowOnlySelected(false);
                }}
                className={`inline-flex items-center space-x-1 px-2 sm:px-2.5 py-1 rounded-full text-[0.7rem] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  showOnlyShared
                    ? 'bg-amber-800 text-white shadow-xs'
                    : 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
                }`}
                title="관리자 공유 찬송가만 보기"
              >
                <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>공유 {sharedCount}곡</span>
              </button>
            )}

            {selectedCount > 0 && (
              <button
                type="button"
                id="btn-filter-selected-only"
                onClick={() => {
                  setShowOnlySelected(!showOnlySelected);
                  if (!showOnlySelected) setShowOnlyShared(false);
                }}
                className={`inline-flex items-center space-x-1 px-2 sm:px-2.5 py-1 rounded-full text-[0.7rem] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  showOnlySelected
                    ? 'bg-amber-800 text-white shadow-xs'
                    : 'bg-stone-100 text-stone-800 border border-stone-300 hover:bg-stone-200'
                }`}
                title="선택한 곡만 보기"
              >
                <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>선택 {selectedCount}곡</span>
              </button>
            )}

            {selectedCount > 0 && (
              <button
                type="button"
                id="btn-chapter-share-selected"
                onClick={handleDirectShareClick}
                disabled={isDirectSharing}
                className="inline-flex items-center space-x-1 px-2 sm:px-2.5 py-1 rounded-full text-[0.7rem] sm:text-xs font-bold bg-amber-800 text-white hover:bg-amber-900 transition-all cursor-pointer shadow-2xs active:scale-95 whitespace-nowrap disabled:opacity-50"
                title="선택한 곡들을 모든 교인 앱에 즉시 전체 공유"
              >
                <Share2 className="w-3 h-3 shrink-0" />
                <span>{isDirectSharing ? '공유중...' : '전체 공유'}</span>
              </button>
            )}

            <span className="text-[0.7rem] sm:text-xs text-stone-500 font-mono whitespace-nowrap">
              {filteredHymns.length} / {hymns.length}곡
            </span>
          </div>
        </div>

        {shareToast && (
          <div className="mb-2 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center space-x-1.5 text-xs sm:text-sm font-bold text-emerald-800 animate-in fade-in duration-150">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{shareToast}</span>
          </div>
        )}

        {/* Search Bar with generous height to prevent top cut off */}
        <div className="relative pt-0.5">
          <div className="absolute inset-y-0 left-0 pl-3.5 pt-0.5 flex items-center pointer-events-none text-stone-400">
            <Search className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
          </div>
          <input
            id="input-chapter-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="장 번호(예: 452) 또는 제목으로 검색"
            className="w-full pl-9 pr-9 h-10 sm:h-11 bg-stone-50 border border-stone-200 rounded-xl text-xs sm:text-sm md:text-base leading-normal focus:outline-none focus:ring-2 focus:ring-amber-800 focus:bg-white transition-all placeholder:text-stone-400"
          />
          {searchQuery && (
            <button
              id="btn-clear-chapter-search"
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 right-0 pr-3 pt-0.5 flex items-center text-stone-400 hover:text-stone-600 cursor-pointer"
              aria-label="검색어 지우기"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Shared Hymns Banner in Chapter List */}
        {sharedSelection && sharedSelection.isActive && sharedChaptersSet.size > 0 && !showOnlyShared && (
          <div
            onClick={() => setShowOnlyShared(true)}
            className="mt-2 sm:mt-2.5 p-2 sm:p-2.5 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 rounded-xl flex items-center justify-between text-xs sm:text-sm text-amber-950 cursor-pointer hover:bg-amber-100/90 transition-all shadow-2xs"
          >
            <div className="flex items-center space-x-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
              <Users className="w-3.5 h-3.5 text-amber-800 shrink-0" />
              <span className="font-bold text-amber-900 truncate">
                {sharedSelection.title || '예배 찬송'} ({sharedChaptersSet.size}곡)
              </span>
            </div>
            <span className="text-[0.7rem] sm:text-xs font-bold text-amber-800 shrink-0 ml-2 bg-white px-2 py-0.5 rounded-md border border-amber-200">
              찬송곡 보기 →
            </span>
          </div>
        )}

        {showOnlyShared && (
          <div className="mt-2 sm:mt-2.5 p-2 bg-amber-800 text-white rounded-xl flex items-center justify-between text-xs sm:text-sm shadow-xs">
            <div className="flex items-center space-x-1.5 truncate">
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="font-bold truncate">
                {sharedSelection?.title || '예배 찬송'} ({sharedChaptersSet.size}곡) 보기 중
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowOnlyShared(false)}
              className="text-[0.7rem] sm:text-xs font-bold text-amber-100 bg-amber-900/60 px-2 py-0.5 rounded hover:text-white shrink-0 ml-2"
            >
              전체 목록 보기
            </button>
          </div>
        )}
      </header>

      {/* Main List */}
      <main className="flex-1 w-full bg-white">
        {hymns.length === 0 ? (
          <div className="bg-white p-8 text-center my-6 max-w-sm mx-auto">
            <div className="w-12 h-12 bg-amber-50 text-amber-700 rounded-xl flex items-center justify-center mx-auto mb-3">
              <CloudUpload className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-stone-900 mb-1">등록된 찬송가가 없습니다</h2>
            <p className="text-xs text-stone-500 mb-5 leading-relaxed">
              관리자 메뉴에서 통일찬송가 목차와
              <br />
              악보 파일을 등록해 주세요.
            </p>
            <button
              id="btn-empty-goto-register"
              onClick={handleGoToRegisterClick}
              className="w-full bg-stone-900 hover:bg-stone-800 active:scale-[0.99] text-white text-sm font-medium py-2.5 px-4 rounded-xl transition-all cursor-pointer"
            >
              관리자 자료 등록하기
            </button>
          </div>
        ) : filteredHymns.length === 0 ? (
          <div className="bg-white p-8 text-center my-6">
            <p className="text-sm font-medium text-stone-700 mb-1">
              {showOnlySelected
                ? '선택된 찬송가가 없습니다.'
                : `"${searchQuery}" 검색 결과가 없습니다.`}
            </p>
            <p className="text-xs text-stone-400">
              {showOnlySelected
                ? '목록에서 원하는 찬송가의 체크 버튼을 눌러 선택해 보세요.'
                : '찬송가 제목의 일부 또는 장 번호로 다시 검색해 보세요.'}
            </p>
          </div>
        ) : (
          <div className="w-full divide-y divide-stone-100 bg-white">
            {filteredHymns.map((hymn) => {
              const isSelected = (selectedChapters || []).includes(hymn.chapter);
              return (
                <div
                  key={hymn.chapter}
                  className={`flex items-center justify-between px-3 sm:px-5 py-2.5 sm:py-3 md:py-3.5 hover:bg-stone-50 active:bg-stone-100 transition-colors group ${
                    isSelected ? 'bg-amber-50/40' : ''
                  }`}
                >
                  {/* Selection Toggle Button */}
                  <button
                    type="button"
                    id={`btn-toggle-select-${hymn.chapter}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onToggleSelectChapter) {
                        onToggleSelectChapter(hymn.chapter);
                      }
                    }}
                    className="p-1.5 -ml-1 mr-1 rounded-full hover:bg-stone-100 transition-colors shrink-0 cursor-pointer"
                    title={isSelected ? '선택 해제' : '곡 선택 (초기화면 리스트에 추가)'}
                    aria-label={isSelected ? `${hymn.chapter}장 선택 해제` : `${hymn.chapter}장 선택`}
                  >
                    {isSelected ? (
                      <CheckCircle2 className="w-5 h-5 sm:w-5.5 sm:h-5.5 text-amber-800 fill-amber-100" />
                    ) : (
                      <Circle className="w-5 h-5 sm:w-5.5 sm:h-5.5 text-stone-300 hover:text-stone-400" />
                    )}
                  </button>

                  {/* Clickable Area to view Sheet */}
                  <button
                    id={`btn-hymn-${hymn.chapter}`}
                    onClick={() => onSelectHymn(hymn)}
                    className="flex-1 flex items-center space-x-2.5 sm:space-x-3 text-left min-w-0 cursor-pointer"
                  >
                    <span className="w-11 sm:w-13 font-mono text-xs sm:text-sm font-bold text-amber-800 shrink-0 text-right">
                      {hymn.chapter}장
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center space-x-1.5">
                        <span className="text-sm sm:text-base font-medium text-stone-900 truncate group-hover:text-amber-900 transition-colors">
                          {hymn.title}
                        </span>
                        {sharedChaptersSet.has(hymn.chapter) && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 text-[0.65rem] sm:text-xs font-bold border border-amber-300 shrink-0">
                            공유
                          </span>
                        )}
                      </div>
                      {hymn.topics && hymn.topics.length > 0 && (
                        <span className="text-[0.68rem] sm:text-xs text-stone-400 truncate block mt-0.5">
                          {hymn.topics.join(' · ')}
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Direct Manage Button */}
                  <button
                    id={`btn-manage-hymn-${hymn.chapter}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEditClick(hymn);
                    }}
                    className="p-2 ml-1 text-stone-300 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                    title={`${hymn.chapter}장 악보/제목 개별 관리`}
                  >
                    <Settings className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Sticky Bottom Bar when hymns are selected */}
      {selectedCount > 0 && (
        <div className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-xs border-t border-amber-200 px-3 sm:px-5 py-2 sm:py-2.5 shadow-lg flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="py-2 sm:py-2.5 px-3 sm:px-4 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-800 text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            선택 확인 ({selectedCount}곡)
          </button>

          <button
            type="button"
            id="btn-chapter-bottom-direct-share"
            onClick={handleDirectShareClick}
            disabled={isDirectSharing}
            className="flex-1 py-2 sm:py-2.5 px-3 sm:px-4 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs sm:text-sm font-bold shadow-xs transition-all flex items-center justify-center space-x-1.5 cursor-pointer active:scale-98 whitespace-nowrap disabled:opacity-50"
          >
            <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>
              {isDirectSharing
                ? '전체 교인 앱에 공유 중...'
                : `선택한 찬송가 전체 공유 올리기 (${selectedCount}곡)`}
            </span>
          </button>
        </div>
      )}

      {/* Edit Modal */}
      {selectedHymnForEdit && isAdmin && (
        <SingleSheetUploadModal
          hymn={selectedHymnForEdit}
          isOpen={!!selectedHymnForEdit}
          onClose={() => setSelectedHymnForEdit(null)}
          onUpdated={onUpdateHymns}
        />
      )}

      {/* Admin Password Modal */}
      <AdminPasswordModal
        isOpen={showAdminModal}
        onClose={() => setShowAdminModal(false)}
        onSuccess={handleAdminSuccess}
        title={
          pendingAction === 'share' || pendingAction === 'direct_share'
            ? '찬송가 전체 공유 관리자 인증'
            : '관리자 인증'
        }
        description={
          pendingAction === 'share' || pendingAction === 'direct_share'
            ? '관리자 비밀번호(3247)를 입력하시면 모든 교인 앱에 즉시 공유됩니다.'
            : pendingAction === 'edit'
            ? '악보 수정 및 설정을 위해 관리자 비밀번호(3247)를 입력해 주세요.'
            : '자료 등록을 위해 관리자 비밀번호(3247)를 입력해 주세요.'
        }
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
          if (saved && saved.isActive && saved.chapters.length > 0) {
            setShowOnlyShared(true);
          }
        }}
      />
    </div>
  );
};
