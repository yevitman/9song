import React, { useEffect, useState } from 'react';
import { ArrowLeft, FileQuestion, ZoomIn, ZoomOut, RotateCcw, Wrench, RefreshCw, Settings } from 'lucide-react';
import { Hymn } from '../types';
import { getSheet, getHymn, verifyAndRepairDatabaseIntegrity } from '../services/db';
import { SingleSheetUploadModal } from './SingleSheetUploadModal';
import { AdminPasswordModal, isAdminAuthenticated } from './AdminPasswordModal';
import { FaithUnionNavButton } from './FaithUnionNavButton';
import { HymnMidiPlayerBar } from './HymnMidiPlayerBar';

interface SheetViewerProps {
  hymn: Hymn;
  onClose: () => void;
  onGoToRegister: () => void;
  onUpdated?: () => void;
}

export const SheetViewer: React.FC<SheetViewerProps> = ({
  hymn,
  onClose,
  onGoToRegister,
  onUpdated,
}) => {
  const [sheetUrl, setSheetUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [currentHymn, setCurrentHymn] = useState<Hymn>(hymn);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showAdminAuthModal, setShowAdminAuthModal] = useState(false);
  const [isRefreshingSheet, setIsRefreshingSheet] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('hymn_sheet_zoom_level');
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 60 && parsed <= 200) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return 100;
  });
  const [isRepairing, setIsRepairing] = useState(false);
  const [repairNotice, setRepairNotice] = useState<string | null>(null);

  const updateZoom = (nextZoom: number) => {
    const clamped = Math.max(60, Math.min(200, nextZoom));
    setZoomLevel(clamped);
    try {
      localStorage.setItem('hymn_sheet_zoom_level', String(clamped));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    setCurrentHymn(hymn);
  }, [hymn]);

  const handleGoToRegisterWithAuth = () => {
    if (isAdminAuthenticated()) {
      onGoToRegister();
    } else {
      setShowAdminAuthModal(true);
    }
  };

  const handleQuickRepair = async () => {
    setIsRepairing(true);
    setRepairNotice('데이터베이스 무결성 검증 및 악보 인덱스 복구 중...');
    try {
      const report = await verifyAndRepairDatabaseIntegrity();
      setRepairNotice(
        report.isHealthy
          ? '무결성 점검 완료: 악보 인덱스가 정상 복구되었습니다.'
          : `점검 완료: ${report.totalAvailableSheets}곡 악보 연결됨.`
      );
      setRefreshKey((k) => k + 1);
      if (onUpdated) onUpdated();
    } catch (err) {
      console.error('악보 인덱스 복구 오류:', err);
      setRepairNotice('복구 중 오류가 발생했습니다.');
    } finally {
      setIsRepairing(false);
    }
  };

  const handleForceRefreshSheet = async () => {
    setIsRefreshingSheet(true);
    try {
      const freshBlob = await getSheet(currentHymn.chapter, true);
      if (freshBlob) {
        setSheetUrl(URL.createObjectURL(freshBlob));
        setRepairNotice('중앙 서버의 최신 악보를 새로 동기화했습니다.');
        setTimeout(() => setRepairNotice(null), 3000);
      }
    } catch {
      // ignore
    } finally {
      setIsRefreshingSheet(false);
      setRefreshKey((k) => k + 1);
    }
  };

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    async function loadSheet() {
      setLoading(true);
      setError(null);
      try {
        // 1. Check local IndexedDB first (for instant cached or offline rendering)
        const rawSheet = await getSheet(currentHymn.chapter);
        if (!active) return;

        let blob: Blob | null = null;
        if (rawSheet instanceof Blob && rawSheet.size > 0) {
          blob = rawSheet;
        } else if (
          rawSheet &&
          typeof rawSheet === 'object' &&
          'blob' in rawSheet &&
          (rawSheet as { blob: Blob }).blob instanceof Blob
        ) {
          blob = (rawSheet as { blob: Blob }).blob;
        }

        if (blob) {
          const url = URL.createObjectURL(blob);
          objectUrl = url;
          setSheetUrl(url);
          setError(null);

          // Silent background check: compare local size with central server.
          // If server has an updated/stitched sheet with different size, update automatically!
          fetch(`/api/sheets/${currentHymn.chapter}`, { method: 'HEAD' })
            .then(async (headRes) => {
              if (!active) return;
              const cl = headRes.headers.get('content-length');
              if (cl && blob && Math.abs(parseInt(cl, 10) - blob.size) > 5) {
                const freshBlob = await getSheet(currentHymn.chapter, true);
                if (active && freshBlob) {
                  if (objectUrl) URL.revokeObjectURL(objectUrl);
                  objectUrl = URL.createObjectURL(freshBlob);
                  setSheetUrl(objectUrl);
                }
              }
            })
            .catch(() => {});
        } else {
          // 2. Direct server fallback: avoids local IndexedDB quota exhaustion / blob creation failures
          setSheetUrl(`/api/sheets/${currentHymn.chapter}`);
          setError(null);
        }
      } catch (err) {
        if (!active) return;
        console.warn('로컬 악보 로드 실패, 중앙 서버 직접 연결 시도:', err);
        setSheetUrl(`/api/sheets/${currentHymn.chapter}`);
        setError(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadSheet();

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [currentHymn.chapter, refreshKey]);

  const handleUpdated = async () => {
    try {
      const updated = await getHymn(currentHymn.chapter);
      if (updated) {
        setCurrentHymn(updated);
      }
    } catch {
      // ignore
    }
    setRefreshKey((k) => k + 1);
    if (onUpdated) onUpdated();
  };

  return (
    <div id="sheet-viewer-container" className="fixed inset-0 z-50 bg-white flex flex-col overflow-hidden">
      {/* Header */}
      <header className="h-11 sm:h-13 md:h-14 shrink-0 bg-white border-b border-stone-200 px-2 sm:px-4 flex items-center justify-between shadow-2xs gap-1.5 sm:gap-2">
        <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
          <button
            id="btn-close-sheet"
            onClick={onClose}
            className="flex items-center space-x-1 py-1 sm:py-1.5 px-1.5 sm:px-2.5 text-stone-700 hover:text-stone-950 active:scale-95 transition-colors font-semibold text-xs sm:text-sm rounded-lg hover:bg-stone-100 cursor-pointer whitespace-nowrap"
            aria-label="목차로 돌아가기"
          >
            <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>목차</span>
          </button>
          {/* MIDI Accompaniment Controls */}
          <HymnMidiPlayerBar chapter={currentHymn.chapter} hymnTitle={currentHymn.title} />
        </div>

        <span className="text-xs sm:text-sm md:text-base font-bold text-stone-800 truncate max-w-[180px] sm:max-w-[260px] hidden sm:inline text-center">
          {currentHymn.chapter}장 {currentHymn.title}
        </span>

        {/* Right side controls: Zoom & Sync & Admin Edit */}
        <div className="flex items-center space-x-1 sm:space-x-1.5 shrink-0">
          {/* Zoom controls - visible on both mobile and tablet */}
          <div className="flex items-center bg-stone-100 border border-stone-200/80 rounded-lg p-0.5 text-stone-700">
            <button
              type="button"
              id="btn-zoom-out"
              onClick={() => updateZoom(zoomLevel - 10)}
              className="p-1 hover:bg-white rounded hover:text-stone-900 transition-colors cursor-pointer"
              title="악보 축소"
              aria-label="악보 축소"
            >
              <ZoomOut className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              type="button"
              id="btn-zoom-reset"
              onClick={() => updateZoom(100)}
              className="px-1 sm:px-1.5 text-[0.68rem] sm:text-xs font-mono font-bold hover:bg-white rounded hover:text-stone-900 transition-colors cursor-pointer"
              title="원래 크기 (100%)"
            >
              {zoomLevel}%
            </button>
            <button
              type="button"
              id="btn-zoom-in"
              onClick={() => updateZoom(zoomLevel + 10)}
              className="p-1 hover:bg-white rounded hover:text-stone-900 transition-colors cursor-pointer"
              title="악보 확대"
              aria-label="악보 확대"
            >
              <ZoomIn className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>

          {/* Force Refresh Sheet Button */}
          <button
            type="button"
            id="btn-sheet-refresh-latest"
            onClick={handleForceRefreshSheet}
            disabled={isRefreshingSheet}
            className="p-1 sm:p-1.5 hover:bg-stone-100 rounded-lg text-stone-600 hover:text-amber-800 transition-colors cursor-pointer"
            title="서버 최신 악보 다시 받기 (캐시 갱신)"
            aria-label="서버 최신 악보 새로고침"
          >
            <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isRefreshingSheet ? 'animate-spin text-amber-800' : ''}`} />
          </button>

          {/* Admin Edit Shortcut */}
          <button
            type="button"
            id="btn-sheet-admin-edit"
            onClick={() => {
              if (isAdminAuthenticated()) {
                setShowEditModal(true);
              } else {
                setShowAdminAuthModal(true);
              }
            }}
            className="p-1 sm:p-1.5 hover:bg-amber-50 rounded-lg text-amber-800 hover:text-amber-900 transition-colors cursor-pointer"
            title={`${currentHymn.chapter}장 악보 등록/수정 (관리자)`}
            aria-label="악보 관리"
          >
            <Settings className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          <FaithUnionNavButton />
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto overflow-x-auto bg-stone-50 flex flex-col items-center justify-start p-1 sm:p-3 md:p-5">
        {repairNotice && (
          <div className="w-full max-w-lg sm:max-w-2xl md:max-w-3xl mb-3 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between animate-fadeIn">
            <span>{repairNotice}</span>
            <button
              type="button"
              onClick={() => setRepairNotice(null)}
              className="text-stone-400 hover:text-stone-600 ml-2 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {loading && (
          <div className="flex flex-col items-center justify-center h-64 text-stone-400 my-auto">
            <div className="w-8 h-8 border-2 border-stone-300 border-t-amber-800 rounded-full animate-spin mb-3"></div>
            <p className="text-sm font-medium text-stone-600">악보 불러오는 중...</p>
          </div>
        )}

        {!loading && error && (
          <div className="flex flex-col items-center justify-center max-w-xs sm:max-w-md mx-auto text-center py-12 px-4 my-auto">
            <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center mb-3">
              <FileQuestion className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-stone-900 mb-1">악보 로드 실패</h3>
            <p className="text-xs text-stone-600 mb-5 leading-relaxed">
              {error}
            </p>
            <div className="flex flex-col w-full space-y-2">
              <button
                type="button"
                id="btn-sheet-quick-repair"
                onClick={handleQuickRepair}
                disabled={isRepairing}
                className="w-full bg-amber-800 hover:bg-amber-900 text-white text-xs font-bold py-2.5 px-4 rounded-xl transition-colors shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-50"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>{isRepairing ? '인덱스 복구 중...' : '데이터베이스 무결성 복구 & 새로고침'}</span>
              </button>
              <button
                type="button"
                id="btn-sheet-reload"
                onClick={() => setRefreshKey((k) => k + 1)}
                className="w-full bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-medium py-2 px-3 rounded-xl transition-colors flex items-center justify-center space-x-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>다시 시도</span>
              </button>
              <button
                type="button"
                id="btn-sheet-upload-direct"
                onClick={() => setShowEditModal(true)}
                className="w-full bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-medium py-2 px-3 rounded-xl transition-colors cursor-pointer"
              >
                {currentHymn.chapter}장 악보 수동 등록
              </button>
            </div>
          </div>
        )}

        {!loading && sheetUrl && (
          <div
            className="bg-white shadow-xs rounded-sm overflow-hidden flex flex-col items-center pb-4 transition-all duration-150"
            style={{
              width: `${zoomLevel}%`,
              maxWidth: zoomLevel <= 100 ? '64rem' : 'none',
            }}
          >
            <img
              id="sheet-music-image"
              src={sheetUrl}
              alt={`${currentHymn.chapter}장 ${currentHymn.title} 악보`}
              className="w-full h-auto object-contain block select-none"
              onError={() => {
                setError('악보 이미지를 불러오지 못했습니다. 무결성 점검을 통해 악보 인덱스를 복구해 주세요.');
                setSheetUrl(null);
              }}
            />
          </div>
        )}
      </main>

      {/* Edit modal */}
      {showEditModal && (
        <SingleSheetUploadModal
          hymn={currentHymn}
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          onUpdated={handleUpdated}
        />
      )}

      {/* Admin Password Modal */}
      <AdminPasswordModal
        isOpen={showAdminAuthModal}
        onClose={() => setShowAdminAuthModal(false)}
        onSuccess={() => {
          setShowAdminAuthModal(false);
          onGoToRegister();
        }}
        title="자료 등록 관리자 인증"
        description="자료 등록 메뉴는 관리자 비밀번호(3247) 입력 후 접근 가능합니다."
      />
    </div>
  );
};

