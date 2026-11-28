import React, { useState, useMemo } from 'react';
import { ArrowLeft, ChevronRight, Plus, Check, Bookmark, CheckCircle2, Circle, Share2, ShieldCheck } from 'lucide-react';
import { Hymn, SharedSelection } from '../types';
import { TOPIC_NAMES } from '../data/topicClassification';
import { updateHymnTopics } from '../services/db';
import { saveSharedSelectionToServer } from '../services/sharedSelection';
import { AdminPasswordModal, isAdminAuthenticated } from './AdminPasswordModal';

interface TopicListViewProps {
  hymns: Hymn[];
  initialTopic?: string | null;
  selectedChapters: number[];
  onToggleSelectChapter: (chapter: number) => void;
  onSelectHymn: (hymn: Hymn) => void;
  onBack: () => void;
  onUpdateHymns: () => void;
  onGoToRegister: () => void;
  sharedSelection?: SharedSelection | null;
  onUpdateSharedSelection?: (selection: SharedSelection | null) => void;
}

export const TopicListView: React.FC<TopicListViewProps> = ({
  hymns = [],
  initialTopic = null,
  selectedChapters = [],
  onToggleSelectChapter,
  onSelectHymn,
  onBack,
  onUpdateHymns,
  onGoToRegister,
  sharedSelection = null,
  onUpdateSharedSelection,
}) => {
  const [selectedTopic, setSelectedTopic] = useState<string | null>(initialTopic);
  const [isManagingTopic, setIsManagingTopic] = useState(false);
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [pendingAction, setPendingAction] = useState<'register' | 'direct_share'>('register');
  const [isDirectSharing, setIsDirectSharing] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);

  React.useEffect(() => {
    if (initialTopic !== undefined) {
      setSelectedTopic(initialTopic);
    }
  }, [initialTopic]);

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

  const handleGoToRegisterClick = () => {
    if (isAdminAuthenticated()) {
      onGoToRegister();
    } else {
      setPendingAction('register');
      setShowAdminModal(true);
    }
  };

  // Pre-calculate count of hymns in each topic
  const topicCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const name of TOPIC_NAMES) {
      counts[name] = 0;
    }
    for (const h of hymns || []) {
      if (Array.isArray(h.topics)) {
        for (const t of h.topics) {
          if (counts[t] !== undefined) {
            counts[t]++;
          }
        }
      }
    }
    return counts;
  }, [hymns]);

  // Hymns belonging to the currently selected topic
  const hymnsInTopic = useMemo(() => {
    if (!selectedTopic) return [];
    return (hymns || []).filter((h) => Array.isArray(h.topics) && h.topics.includes(selectedTopic));
  }, [hymns, selectedTopic]);

  // Toggle a topic for a hymn
  const handleToggleTopic = async (hymn: Hymn, topic: string) => {
    const currentTopics = (hymn && hymn.topics) || [];
    const newTopics = currentTopics.includes(topic)
      ? currentTopics.filter((t) => t !== topic)
      : [...currentTopics, topic];

    await updateHymnTopics(hymn.chapter, newTopics);
    onUpdateHymns();
  };

  const selectedCount = (selectedChapters || []).length;

  return (
    <div className="flex flex-col min-h-screen bg-white w-full max-w-lg sm:max-w-2xl md:max-w-3xl lg:max-w-4xl mx-auto">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-stone-200 px-3 sm:px-5 py-2.5 sm:py-3">
        <div className="flex items-center justify-between">
          <button
            id="btn-back-topic"
            onClick={() => {
              if (isManagingTopic) {
                setIsManagingTopic(false);
              } else {
                onBack();
              }
            }}
            className="flex items-center space-x-1 py-1 sm:py-1.5 pr-3 text-stone-600 hover:text-stone-900 transition-colors cursor-pointer shrink-0"
            aria-label="뒤로 가기"
          >
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="text-xs sm:text-sm font-medium">
              {isManagingTopic ? selectedTopic : '처음으로'}
            </span>
          </button>

          <h1 className="text-sm sm:text-base md:text-lg font-bold text-stone-900 truncate max-w-[200px] sm:max-w-[280px]">
            {isManagingTopic ? `${selectedTopic} 찬송가 편집` : selectedTopic || '주제별 찬송가'}
          </h1>

          <div className="flex items-center justify-end space-x-1.5 min-w-[56px]">
            {selectedCount > 0 ? (
              <button
                type="button"
                id="btn-topic-share-selected"
                onClick={handleDirectShareClick}
                disabled={isDirectSharing}
                className="inline-flex items-center space-x-1 px-2 sm:px-2.5 py-1 rounded-full text-[0.7rem] sm:text-xs font-bold bg-amber-800 text-white hover:bg-amber-900 transition-all cursor-pointer shadow-2xs active:scale-95 whitespace-nowrap disabled:opacity-50"
                title="선택한 곡들을 모든 교인 앱에 즉시 전체 공유"
              >
                <Share2 className="w-3 h-3 shrink-0" />
                <span>{isDirectSharing ? '공유중...' : `전체 공유 (${selectedCount})`}</span>
              </button>
            ) : null}
          </div>
        </div>

        {shareToast && (
          <div className="mt-2 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center space-x-1.5 text-xs sm:text-sm font-bold text-emerald-800 animate-in fade-in duration-150">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{shareToast}</span>
          </div>
        )}
      </header>

      {/* Quick Topic Switcher Bar */}
      {selectedTopic && !isManagingTopic && (
        <div className="flex items-center space-x-1.5 overflow-x-auto px-3 sm:px-5 py-2 bg-stone-50/90 border-b border-stone-200/80 scrollbar-none sticky top-[49px] sm:top-[57px] z-20">
          {TOPIC_NAMES.map((name) => (
            <button
              key={name}
              onClick={() => setSelectedTopic(name)}
              className={`px-2.5 py-1 rounded-full text-xs sm:text-sm whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                selectedTopic === name
                  ? 'bg-emerald-700 text-white font-bold shadow-2xs'
                  : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-100 font-medium'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      {/* Main Container */}
      <main className="flex-1 w-full bg-white">
        {hymns.length === 0 ? (
          <div className="bg-white p-8 text-center my-6 max-w-sm mx-auto">
            <div className="w-12 h-12 bg-emerald-50 text-emerald-700 rounded-xl flex items-center justify-center mx-auto mb-3">
              <Bookmark className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-stone-900 mb-1">등록된 찬송가가 없습니다</h2>
            <p className="text-xs text-stone-500 mb-5 leading-relaxed">
              관리자 메뉴에서 구찬송가 목차와 악보를 등록하신 후
              <br />
              원하시는 주제로 자유롭게 분류하실 수 있습니다.
            </p>
            <button
              id="btn-topic-empty-goto-register"
              onClick={handleGoToRegisterClick}
              className="w-full bg-stone-900 hover:bg-stone-800 text-white text-sm font-medium py-2.5 px-4 rounded-xl transition-all"
            >
              관리자 자료 등록하기
            </button>
          </div>
        ) : isManagingTopic && selectedTopic ? (
          /* Manage which hymns belong to selected topic */
          <div className="space-y-3 p-3">
            <div className="bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 text-xs text-emerald-900 truncate whitespace-nowrap">
              <span className="font-bold">[{selectedTopic}]</span> 찬송가를 터치하여 체크/해제하세요 (중복 선택 가능)
            </div>

            {/* Filter in management */}
            <div className="relative pt-0.5">
              <input
                id="input-topic-member-search"
                type="text"
                value={memberSearchQuery}
                onChange={(e) => setMemberSearchQuery(e.target.value)}
                placeholder="장 번호 또는 제목으로 찾기"
                className="w-full px-3.5 h-11 bg-stone-50 border border-stone-200 rounded-xl text-sm leading-normal focus:outline-none focus:ring-2 focus:ring-amber-800 focus:bg-white transition-all"
              />
            </div>

            <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-100 overflow-hidden shadow-2xs max-h-[65vh] overflow-y-auto">
              {(hymns || [])
                .filter((h) => {
                  const q = memberSearchQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    (h.title || '').toLowerCase().includes(q) ||
                    (h.chapter || '').toString() === q ||
                    `${h.chapter}장`.includes(q)
                  );
                })
                .map((hymn) => {
                  const isChecked = Boolean(selectedTopic && Array.isArray(hymn.topics) && hymn.topics.includes(selectedTopic));
                  return (
                    <button
                      key={hymn.chapter}
                      id={`toggle-topic-${hymn.chapter}`}
                      onClick={() => selectedTopic && handleToggleTopic(hymn, selectedTopic)}
                      className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-stone-50 active:bg-stone-100 transition-colors"
                    >
                      <div className="flex items-center space-x-3 truncate pr-2">
                        <span className="w-10 text-right font-bold text-amber-800 text-sm font-mono">
                          {hymn.chapter}장
                        </span>
                        <span className="text-sm font-medium text-stone-900 truncate">
                          {hymn.title}
                        </span>
                      </div>
                      <div
                        className={`w-6 h-6 rounded-md flex items-center justify-center border transition-all ${
                          isChecked
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-stone-300 bg-white'
                        }`}
                      >
                        {isChecked && <Check className="w-4 h-4" />}
                      </div>
                    </button>
                  );
                })}
            </div>

            <button
              id="btn-finish-managing-topic"
              onClick={() => setIsManagingTopic(false)}
              className="w-full bg-stone-900 hover:bg-stone-800 text-white font-medium py-3 rounded-xl text-sm transition-colors"
            >
              완료 ({hymnsInTopic.length}곡 선택됨)
            </button>
          </div>
        ) : selectedTopic ? (
          /* Hymns in selected topic */
          <div>
            <div className="px-4 py-2.5 bg-stone-50 border-b border-stone-100">
              <span className="text-xs text-stone-600 font-medium">
                {selectedTopic} 찬송가 ({hymnsInTopic.length}곡)
              </span>
            </div>

            {hymnsInTopic.length === 0 ? (
              <div className="bg-white p-8 text-center my-6 max-w-sm mx-auto">
                <p className="text-sm font-medium text-stone-700 mb-1">
                  이 주제로 등록된 찬송가가 없습니다.
                </p>
                <p className="text-xs text-stone-400 mb-4">
                  [찬송가 추가/제거] 버튼을 눌러 이 주제에 찬송가를 분류해 보세요.
                </p>
                <button
                  id="btn-topic-empty-add"
                  onClick={() => setIsManagingTopic(true)}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold py-2 px-4 rounded-xl"
                >
                  찬송가 분류하기
                </button>
              </div>
            ) : (
              <div className="w-full divide-y divide-stone-100 bg-white">
                {hymnsInTopic.map((hymn) => {
                  const isSelected = (selectedChapters || []).includes(hymn.chapter);
                  return (
                    <div
                      key={hymn.chapter}
                      className={`flex items-center justify-between px-3 sm:px-5 py-2.5 sm:py-3 md:py-3.5 hover:bg-stone-50 active:bg-stone-100 transition-colors group ${
                        isSelected ? 'bg-amber-50/40' : ''
                      }`}
                    >
                      <button
                        type="button"
                        id={`btn-topic-toggle-select-${hymn.chapter}`}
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
                          <CheckCircle2 className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-amber-800 fill-amber-100" />
                        ) : (
                          <Circle className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-stone-300 hover:text-stone-400" />
                        )}
                      </button>

                      <button
                        id={`topic-hymn-${hymn.chapter}`}
                        onClick={() => onSelectHymn(hymn)}
                        className="flex-1 flex items-center space-x-2.5 sm:space-x-3 text-left min-w-0 cursor-pointer"
                      >
                        <span className="w-11 sm:w-13 shrink-0 text-right font-bold text-amber-800 text-xs sm:text-sm md:text-base font-mono">
                          {hymn.chapter}장
                        </span>
                        <span className="text-xs sm:text-sm md:text-base font-medium text-stone-900 group-hover:text-emerald-800 transition-colors truncate flex-1">
                          {hymn.title}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Topic categories list */
          <div className="w-full divide-y divide-stone-100 bg-white">
            {TOPIC_NAMES.map((name) => {
              const count = topicCounts[name] || 0;
              return (
                <button
                  key={name}
                  id={`topic-category-${name}`}
                  onClick={() => setSelectedTopic(name)}
                  className="w-full px-3.5 sm:px-5 py-3 sm:py-4 flex items-center justify-between text-left hover:bg-stone-50 active:bg-stone-100 transition-colors group"
                >
                  <div className="flex items-center space-x-3">
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-600 group-hover:scale-125 transition-transform" />
                    <span className="text-xs sm:text-sm md:text-base font-medium text-stone-900 group-hover:text-emerald-800 transition-colors">
                      {name}
                    </span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span
                      className={`text-xs sm:text-sm font-mono px-2 py-0.5 rounded-full ${
                        count > 0
                          ? 'bg-emerald-50 text-emerald-700 font-semibold'
                          : 'bg-stone-100 text-stone-400'
                      }`}
                    >
                      {count}곡
                    </span>
                    <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 text-stone-300 group-hover:text-stone-500" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>

      {/* Sticky Bottom Bar when hymns are selected */}
      {selectedCount > 0 && !isManagingTopic && (
        <div className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-xs border-t border-amber-200 px-3 sm:px-5 py-2.5 sm:py-3 shadow-lg flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="py-2 sm:py-2.5 px-3 sm:px-4 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-800 text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            선택 확인 ({selectedCount}곡)
          </button>

          <button
            type="button"
            id="btn-topic-bottom-direct-share"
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

      {/* Admin Password Modal */}
      <AdminPasswordModal
        isOpen={showAdminModal}
        onClose={() => setShowAdminModal(false)}
        onSuccess={async () => {
          setShowAdminModal(false);
          if (pendingAction === 'direct_share') {
            await executeDirectShare();
          } else {
            onGoToRegister();
          }
        }}
        title={pendingAction === 'direct_share' ? '찬송가 전체 공유 관리자 인증' : '자료 등록 관리자 인증'}
        description={
          pendingAction === 'direct_share'
            ? '관리자 비밀번호(3247)를 입력하시면 모든 교인 앱에 즉시 공유됩니다.'
            : '자료 등록을 위해 관리자 비밀번호(3247)를 입력해 주세요.'
        }
      />
    </div>
  );
};
