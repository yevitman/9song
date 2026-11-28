import React, { useState, useEffect, useMemo } from 'react';
import { Trash2, CheckCircle2, Check, Search, Circle, X } from 'lucide-react';
import { Hymn, SharedSelection } from '../types';
import { TOPIC_NAMES, classifyHymnTopics } from '../data/topicClassification';
import { setCachedSharedSelection, deleteSharedSelectionFromServer } from '../services/sharedSelection';

interface ShareSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  hymns: Hymn[];
  initialChapters: number[];
  currentSharedSelection: SharedSelection | null;
  onSharedSuccess: (saved: SharedSelection | null) => void;
}

export const ShareSelectionModal: React.FC<ShareSelectionModalProps> = ({
  isOpen,
  onClose,
  hymns = [],
  initialChapters = [],
  currentSharedSelection,
  onSharedSuccess,
}) => {
  const [selectedChapters, setSelectedChapters] = useState<number[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTopic, setSelectedTopic] = useState<string>('전체');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Sync state when modal opens
  useEffect(() => {
    if (isOpen) {
      if (currentSharedSelection && currentSharedSelection.isActive && currentSharedSelection.chapters.length > 0) {
        setSelectedChapters(
          initialChapters.length > 0
            ? Array.from(new Set([...initialChapters]))
            : [...currentSharedSelection.chapters]
        );
      } else {
        setSelectedChapters([...initialChapters]);
      }
      setStatusMsg(null);
      setSearchQuery('');
      setSelectedTopic('전체');
    }
  }, [isOpen, initialChapters, currentSharedSelection]);

  const selectedSet = useMemo(() => new Set<number>(selectedChapters), [selectedChapters]);

  // Ensure every hymn has topics classified
  const enrichedHymns = useMemo(() => {
    return hymns.map((h) => {
      const topics =
        Array.isArray(h.topics) && h.topics.length > 0
          ? h.topics
          : classifyHymnTopics(h.chapter);
      return { ...h, topics };
    });
  }, [hymns]);

  // Topic counts calculation
  const topicCounts = useMemo(() => {
    const counts: Record<string, number> = { 전체: enrichedHymns.length };
    for (const name of TOPIC_NAMES) {
      counts[name] = 0;
    }
    for (const h of enrichedHymns) {
      for (const t of h.topics) {
        if (counts[t] !== undefined) {
          counts[t]++;
        }
      }
    }
    return counts;
  }, [enrichedHymns]);

  // Filter hymns based on topic tab and search query
  const filteredHymns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = enrichedHymns;

    // Filter by topic tab
    if (selectedTopic === '선택됨') {
      list = list.filter((h) => selectedSet.has(h.chapter));
    } else if (selectedTopic !== '전체') {
      list = list.filter((h) => h.topics.includes(selectedTopic));
    }

    // Filter by search query
    if (!q) return list;

    return list.filter((h) => {
      const matchChapter = h.chapter.toString().includes(q);
      const matchTitle = h.title.toLowerCase().includes(q);
      const matchTopic = h.topics.some((t) => t.toLowerCase().includes(q));
      return matchChapter || matchTitle || matchTopic;
    });
  }, [enrichedHymns, selectedTopic, selectedSet, searchQuery]);

  if (!isOpen) return null;

  const handleToggleChapter = (chapter: number) => {
    setSelectedChapters((prev) => {
      if (prev.includes(chapter)) {
        return prev.filter((c) => c !== chapter);
      } else {
        return [...prev, chapter];
      }
    });
  };

  const handleSubmitShare = async () => {
    if (selectedChapters.length === 0) {
      await handleUnshare();
      return;
    }

    try {
      setIsSubmitting(true);
      setStatusMsg(null);

      const res = await fetch('/api/shared-selection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: currentSharedSelection?.title || '이번 주 예배 찬송',
          chapters: selectedChapters,
          notice: currentSharedSelection?.notice || '',
          isActive: true,
          updatedBy: '관리자',
        }),
      });

      if (!res.ok) throw new Error('서버 저장 실패');
      const data = await res.json();

      if (data.success && data.selection) {
        setCachedSharedSelection(data.selection);
        setStatusMsg({
          type: 'success',
          text: `총 ${selectedChapters.length}곡이 모든 사용자에게 공유되었습니다!`,
        });
        onSharedSuccess(data.selection);
        setTimeout(() => {
          onClose();
        }, 500);
      } else {
        throw new Error(data.error || '저장 실패');
      }
    } catch (err: any) {
      console.error(err);
      setStatusMsg({
        type: 'error',
        text: err.message || '공유 중 오류가 발생했습니다.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUnshare = async () => {
    if (!window.confirm('전체 사용자에게 공유 중인 찬송가를 해제하시겠습니까?')) {
      return;
    }
    try {
      setIsSubmitting(true);
      setStatusMsg(null);
      await deleteSharedSelectionFromServer();
      
      setStatusMsg({
        type: 'success',
        text: '전체 사용자 공유가 해제되었습니다.',
      });
      onSharedSuccess(null);
      setTimeout(() => {
        onClose();
      }, 500);
    } catch (err: any) {
      console.error(err);
      setStatusMsg({
        type: 'error',
        text: err.message || '해제 중 오류가 발생했습니다.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 pt-6 sm:p-4 sm:pt-6 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg sm:max-w-xl md:max-w-2xl overflow-hidden border border-stone-200 flex flex-col max-h-[88vh] sm:max-h-[90vh]">
        {/* Body */}
        <div className="pt-4 px-3 sm:px-4 pb-2.5 overflow-hidden flex flex-col flex-1 space-y-2">
          {/* Status Message */}
          {statusMsg && (
            <div
              className={`p-2 rounded-xl text-xs flex items-center space-x-2 font-medium shrink-0 ${
                statusMsg.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {statusMsg.type === 'success' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              ) : (
                <X className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Search Bar with clear button - ensures generous top space so it is never clipped */}
          <div className="relative shrink-0 pt-0.5">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="input-share-modal-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="장 번호(예: 452), 제목 또는 주제로 검색"
              className="w-full pl-9 pr-8 h-10 sm:h-11 bg-stone-50 border border-stone-300/90 rounded-xl text-xs sm:text-sm leading-normal focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:bg-white transition-all placeholder:text-stone-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Top Control Bar: "전체" & "선택됨" buttons + Current status */}
          <div className="flex items-center justify-between shrink-0 px-0.5 pt-0.5">
            <div className="flex items-center space-x-1.5">
              <button
                type="button"
                onClick={() => setSelectedTopic('전체')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                  selectedTopic === '전체'
                    ? 'bg-stone-900 text-white shadow-2xs'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                전체 ({enrichedHymns.length})
              </button>

              {selectedChapters.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedTopic('선택됨')}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer flex items-center space-x-1 ${
                    selectedTopic === '선택됨'
                      ? 'bg-amber-800 text-white shadow-2xs'
                      : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                  }`}
                >
                  <span>선택됨</span>
                  <span className="font-bold">({selectedChapters.length})</span>
                </button>
              )}
            </div>

            <span className="text-[10px] sm:text-[10.5px] text-stone-500 font-medium whitespace-nowrap truncate max-w-[130px] text-right">
              {selectedTopic === '전체'
                ? '주제별 분류'
                : selectedTopic === '선택됨'
                ? `선택 ${selectedChapters.length}곡`
                : `${selectedTopic} (${topicCounts[selectedTopic] || 0})`}
            </span>
          </div>

          {/* 12 Topics Grid: 4 columns x 3 rows, compact & fully visible at a glance */}
          <div className="grid grid-cols-4 gap-1 shrink-0 bg-stone-50/80 p-1.5 rounded-xl border border-stone-200/70">
            {TOPIC_NAMES.map((name) => {
              const count = topicCounts[name] || 0;
              const isCurrent = selectedTopic === name;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => setSelectedTopic(name)}
                  className={`flex items-center justify-between px-1.5 py-1 rounded-md text-[10px] sm:text-[10.5px] transition-all cursor-pointer border min-h-[26px] ${
                    isCurrent
                      ? 'bg-emerald-700 text-white font-bold border-emerald-700 shadow-2xs'
                      : 'bg-white text-emerald-950 border-emerald-100/90 hover:bg-emerald-100/70 hover:border-emerald-200 font-medium'
                  }`}
                >
                  <span className="truncate leading-tight">{name}</span>
                  <span
                    className={`text-[8.5px] sm:text-[9px] font-mono shrink-0 ml-0.5 leading-none ${
                      isCurrent ? 'text-emerald-100 font-bold' : 'text-emerald-700/80'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Hymns List (Filtered by Topic and Search) - DENSE layout to show maximum items */}
          <div className="border border-stone-200 rounded-xl bg-white overflow-hidden flex-1 flex flex-col min-h-0">
            <div className="overflow-y-auto divide-y divide-stone-100 flex-1">
              {filteredHymns.length === 0 ? (
                <div className="p-6 text-center">
                  <p className="text-xs font-semibold text-stone-600">
                    {selectedTopic === '선택됨'
                      ? '선택된 찬송가가 없습니다.'
                      : `"${searchQuery || selectedTopic}" 검색 결과가 없습니다.`}
                  </p>
                  <p className="text-[11px] text-stone-400 mt-1">
                    {selectedTopic === '선택됨'
                      ? '주제를 눌러 곡을 터치하여 선택해 보세요.'
                      : '장 번호나 찬송가 제목을 다시 확인해 보세요.'}
                  </p>
                </div>
              ) : (
                filteredHymns.map((hymn) => {
                  const isSelected = selectedSet.has(hymn.chapter);
                  return (
                    <div
                      key={hymn.chapter}
                      onClick={() => handleToggleChapter(hymn.chapter)}
                      className={`flex items-center justify-between px-2.5 py-1.5 hover:bg-stone-50 active:bg-amber-100/60 cursor-pointer transition-colors select-none text-xs min-h-[34px] ${
                        isSelected ? 'bg-amber-50/80 font-medium' : ''
                      }`}
                    >
                      {/* Left: Check Circle + Chapter + Title */}
                      <div className="flex items-center space-x-2 min-w-0 flex-1 mr-2">
                        {/* Check Circle Button */}
                        <div className="shrink-0">
                          {isSelected ? (
                            <CheckCircle2 className="w-4 h-4 text-amber-800 fill-amber-100" />
                          ) : (
                            <Circle className="w-4 h-4 text-stone-300 hover:text-stone-400" />
                          )}
                        </div>

                        {/* Chapter Number */}
                        <span className="w-8 font-mono text-[11px] font-bold text-amber-800 shrink-0 text-right">
                          {hymn.chapter}장
                        </span>

                        {/* Title */}
                        <span
                          className={`truncate text-xs ${
                            isSelected ? 'text-amber-950 font-bold' : 'text-stone-900'
                          }`}
                        >
                          {hymn.title}
                        </span>
                      </div>

                      {/* Right: Topic or Selection Badge */}
                      <div className="shrink-0 flex items-center space-x-1">
                        {isSelected && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 text-[9px] font-bold">
                            선택됨
                          </span>
                        )}
                        {hymn.topics && hymn.topics[0] && (
                          <span className="text-[9.5px] text-stone-400 bg-stone-100/80 px-1.5 py-0.2 rounded hidden xs:inline">
                            {hymn.topics[0]}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-3.5 sm:px-4 py-2.5 bg-stone-50 border-t border-stone-200 flex items-center justify-between space-x-2 shrink-0">
          {(currentSharedSelection || selectedChapters.length > 0) && (
            <button
              type="button"
              id="btn-unshare-selection"
              onClick={handleUnshare}
              disabled={isSubmitting}
              className="text-xs font-bold text-rose-600 hover:text-rose-800 hover:bg-rose-50 border border-rose-200 py-1.5 px-2.5 rounded-xl transition-all disabled:opacity-50 cursor-pointer flex items-center space-x-1 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isSubmitting ? '해제 중...' : '공유 해제'}</span>
            </button>
          )}

          <div className="flex-1 flex items-center justify-end space-x-2 min-w-0">
            <button
              type="button"
              id="btn-cancel-share-modal"
              onClick={onClose}
              disabled={isSubmitting}
              className="py-1.5 px-3 rounded-xl border border-stone-200 text-stone-600 text-xs font-medium hover:bg-stone-100 transition-all disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              취소
            </button>
            <button
              type="button"
              id="btn-confirm-share-selection"
              onClick={handleSubmitShare}
              disabled={isSubmitting || selectedChapters.length === 0}
              className="py-1.5 px-3.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-bold active:scale-98 transition-all shadow-xs flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {isSubmitting
                  ? '공유 반영 중...'
                  : selectedChapters.length > 0
                  ? `전체 공유하기 (${selectedChapters.length}곡)`
                  : '공유하기'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

