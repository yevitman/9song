import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Upload,
  FileText,
  FileArchive,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Sparkles,
  Lock,
  RefreshCw,
  Search,
  Palette,
  Music,
  ShieldCheck,
  Wrench,
  Users,
  Share2,
  Code2,
  Copy,
  ExternalLink,
} from 'lucide-react';
import { Hymn, DatabaseIntegrityReport, SharedSelection } from '../types';
import {
  saveHymns,
  saveMultipleSheets,
  clearAllData,
  clearTopicsAndHymnsOnly,
  applyTongilHymnIndex,
  getAllSheetChapterKeys,
  syncLocalSheetsToServer,
  verifyAndRepairDatabaseIntegrity,
} from '../services/db';
import { getMidiStatus, clearAllMidis, syncLocalMidisToServer } from '../services/midiDb';
import { deleteSharedSelectionFromServer } from '../services/sharedSelection';
import { parseHymnIndexText, extractGifSheetsFromZip } from '../utils/parser';
import {
  AdminPasswordModal,
  isAdminAuthenticated,
  clearAdminAuth,
  isAlwaysPromptPassword,
  setAlwaysPromptPassword,
} from './AdminPasswordModal';
import { SingleSheetUploadModal } from './SingleSheetUploadModal';
import { ColorSettingsModal } from './ColorSettingsModal';
import { MidiZipUploadModal } from './MidiZipUploadModal';
import { ShareSelectionModal } from './ShareSelectionModal';
import { getThemeById } from '../themeConfig';

interface DataRegistrationViewProps {
  hymns: Hymn[];
  sheetCount: number;
  onBack: () => void;
  onDataUpdated: () => void;
  currentThemeId: string;
  onSelectTheme: (themeId: string) => void;
  sharedSelection?: SharedSelection | null;
  onUpdateSharedSelection?: (selection: SharedSelection | null) => void;
  selectedChapters?: number[];
}

export const TRUNCATED_CANDIDATE_HYMNS = [
  // 1~2단만 남아 대부분 잘린 심각한 10곡
  { chapter: 249, title: '주 사랑하는 자 다 찬송할 때에', severity: 'critical', note: '높이 220px (1단만 표시/대부분 잘림)' },
  { chapter: 480, title: '기도하는 이 시간', severity: 'critical', note: '높이 237px (1단만 표시/대부분 잘림)' },
  { chapter: 420, title: '그 누가 나의 괴롬 알며', severity: 'critical', note: '높이 238px (1단만 표시/대부분 잘림)' },
  { chapter: 274, title: '주 예수 넓은 사랑', severity: 'critical', note: '높이 242px (1단만 표시/대부분 잘림)' },
  { chapter: 311, title: '산마다 불이 탄다 고운 단풍에', severity: 'critical', note: '높이 244px (1단만 표시/대부분 잘림)' },
  { chapter: 228, title: '저 좋은 낙원 이르니', severity: 'critical', note: '높이 252px (1단만 표시/대부분 잘림)' },
  { chapter: 394, title: '주를 앙모하는 자', severity: 'critical', note: '높이 270px (1단만 표시/대부분 잘림)' },
  { chapter: 226, title: '저 건너편 강 언덕에', severity: 'critical', note: '높이 276px (1단만 표시/대부분 잘림)' },
  { chapter: 187, title: '너희 죄 흉악하나', severity: 'critical', note: '높이 300px (1단만 표시/대부분 잘림)' },
  { chapter: 434, title: '나의 갈 길 다 가도록', severity: 'critical', note: '높이 300px (1단만 표시/대부분 잘림)' },

  // 1페이지만 등록되고 2페이지(후렴/뒷부분)가 빠진 20곡
  { chapter: 319, title: '온유한 주님의 음성', severity: 'half', note: '높이 478px (후렴구 누락 - 이어붙이기 필요)' },
  { chapter: 404, title: '그 크신 하나님의 사랑', severity: 'half', note: '높이 486px (후렴구 누락 - 이어붙이기 필요)' },
  { chapter: 133, title: '어저께나 오늘이나', severity: 'half', note: '높이 474px (2페이지 누락)' },
  { chapter: 179, title: '이 기쁜 소식을', severity: 'half', note: '높이 452px (2페이지 누락)' },
  { chapter: 211, title: '그 참혹한 십자가에', severity: 'half', note: '높이 490px (2페이지 누락)' },
  { chapter: 236, title: '주 예수 크신 사랑', severity: 'half', note: '높이 494px (2페이지 누락)' },
  { chapter: 253, title: '구원으로 인도하는', severity: 'half', note: '높이 506px (2페이지 누락)' },
  { chapter: 268, title: '온 세상 위하여', severity: 'half', note: '높이 520px (2페이지 누락)' },
  { chapter: 281, title: '아무 흠도 없고', severity: 'half', note: '높이 434px (2페이지 누락)' },
  { chapter: 371, title: '삼천리 반도 금수강산', severity: 'half', note: '높이 532px (2페이지 누락)' },
  { chapter: 375, title: '영광을 받으신 만유의 주여', severity: 'half', note: '높이 510px (2페이지 누락)' },
  { chapter: 379, title: '주의 말씀 듣고서', severity: 'half', note: '높이 514px (2페이지 누락)' },
  { chapter: 385, title: '군기를 손에 높이 들고', severity: 'half', note: '높이 498px (2페이지 누락)' },
  { chapter: 406, title: '내 맘이 낙심되며', severity: 'half', note: '높이 500px (2페이지 누락)' },
  { chapter: 417, title: '큰 죄에 빠진 나를', severity: 'half', note: '높이 556px (2페이지 누락)' },
  { chapter: 476, title: '주 예수 넓은 품에', severity: 'half', note: '높이 506px (2페이지 누락)' },
  { chapter: 519, title: '십자가를 질 수 있나', severity: 'half', note: '높이 504px (2페이지 누락)' },
  { chapter: 530, title: '네 병든 손 내밀라고', severity: 'half', note: '높이 514px (2페이지 누락)' },
  { chapter: 195, title: '이 세상의 모든 죄를', severity: 'half', note: '높이 542px (2페이지 누락)' },
  { chapter: 224, title: '저 요단강 건너편에', severity: 'half', note: '높이 532px (2페이지 누락)' },
];

export const DataRegistrationView: React.FC<DataRegistrationViewProps> = ({
  hymns,
  sheetCount,
  onBack,
  onDataUpdated,
  currentThemeId,
  onSelectTheme,
  sharedSelection = null,
  onUpdateSharedSelection,
  selectedChapters = [],
}) => {
  const [isAdmin, setIsAdmin] = useState(() => isAdminAuthenticated());
  const [alwaysPrompt, setAlwaysPrompt] = useState(() => isAlwaysPromptPassword());
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isUnsharing, setIsUnsharing] = useState(false);
  const [indexStatus, setIndexStatus] = useState<string | null>(null);
  const [indexError, setIndexError] = useState<string | null>(null);
  const [isProcessingIndex, setIsProcessingIndex] = useState(false);
  const [showIndexInput, setShowIndexInput] = useState(false);
  const [rawIndexText, setRawIndexText] = useState('');
  const [isApplyingStandard, setIsApplyingStandard] = useState(false);
  const [standardSuccessMsg, setStandardSuccessMsg] = useState<string | null>(null);
  const [isColorModalOpen, setIsColorModalOpen] = useState(false);
  const [isCopyingFullCode, setIsCopyingFullCode] = useState(false);
  const [fullCodeFeedback, setFullCodeFeedback] = useState<string | null>(null);

  const handleCopyFullCode = async () => {
    try {
      setIsCopyingFullCode(true);
      setFullCodeFeedback(null);
      const res = await fetch('/api/full-code?format=text');
      if (!res.ok) throw new Error('전체 코드를 불러오지 못했습니다.');
      const text = await res.text();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        setFullCodeFeedback(`전체 코드(${text.length.toLocaleString()}자)가 클립보드에 복사되었습니다.`);
      } else {
        throw new Error('클립보드 권한 제한');
      }
    } catch {
      setFullCodeFeedback('바로 복사가 제한된 환경입니다. 아래 "통합 HTML 열기"를 눌러 복사해 주세요.');
    } finally {
      setIsCopyingFullCode(false);
      setTimeout(() => setFullCodeFeedback(null), 5000);
    }
  };

  const handleToggleAlwaysPrompt = (enabled: boolean) => {
    setAlwaysPrompt(enabled);
    setAlwaysPromptPassword(enabled);
  };

  const handleLogout = () => {
    if (window.confirm('관리자 모드에서 로그아웃하시겠습니까?\\n\\n로그아웃 후에는 다시 접속할 때 비밀번호(3247)를 입력해야 합니다.')) {
      clearAdminAuth();
      setIsAdmin(false);
      onBack();
    }
  };

  // Apply standard 1~558 Tongil Hymns
  const handleApplyStandardTongil = async () => {
    try {
      setIsApplyingStandard(true);
      setStandardSuccessMsg(null);
      const count = await applyTongilHymnIndex(true);
      onDataUpdated();
      setStandardSuccessMsg(
        `통일찬송가 ${count}곡 정규 목차가 성공적으로 적용되었습니다. 악보 파일(001~558.gif)과 제목이 정확하게 일치합니다.`
      );
      setTimeout(() => setStandardSuccessMsg(null), 6000);
    } catch (err) {
      console.error(err);
      setIndexError('통일찬송가 목차 적용 중 오류가 발생했습니다.');
    } finally {
      setIsApplyingStandard(false);
    }
  };

  // ZIP upload state
  const [isProcessingZip, setIsProcessingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState<{ current: number; total: number; message: string }>({
    current: 0,
    total: 0,
    message: '',
  });
  const [zipSuccessMsg, setZipSuccessMsg] = useState<string | null>(null);
  const [zipError, setZipError] = useState<string | null>(null);

  // Server sync state
  const [isSyncingServer, setIsSyncingServer] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null);

  // Database Integrity Check & Sheet Index Recovery
  const [integrityReport, setIntegrityReport] = useState<DatabaseIntegrityReport | null>(null);
  const [isCheckingIntegrity, setIsCheckingIntegrity] = useState(false);
  const [integrityError, setIntegrityError] = useState<string | null>(null);

  const handleRunIntegrityCheck = async () => {
    setIsCheckingIntegrity(true);
    setIntegrityError(null);
    try {
      const report = await verifyAndRepairDatabaseIntegrity();
      setIntegrityReport(report);
      onDataUpdated();
    } catch (err) {
      console.error('무결성 검사 실패:', err);
      setIntegrityError('데이터베이스 무결성 검사 중 오류가 발생했습니다.');
    } finally {
      setIsCheckingIntegrity(false);
    }
  };

  // MIDI Management state
  const [midiRegisteredCount, setMidiRegisteredCount] = useState<number>(0);
  const [isMidiModalOpen, setIsMidiModalOpen] = useState<boolean>(false);

  // Truncated / 2-page hymns management state
  const [truncatedFilter, setTruncatedFilter] = useState<'all' | 'critical' | 'half'>('all');
  const [truncatedSearch, setTruncatedSearch] = useState<string>('');

  const filteredTruncatedHymns = React.useMemo(() => {
    return TRUNCATED_CANDIDATE_HYMNS.filter((item) => {
      if (truncatedFilter === 'critical' && item.severity !== 'critical') return false;
      if (truncatedFilter === 'half' && item.severity !== 'half') return false;
      if (truncatedSearch.trim()) {
        const q = truncatedSearch.trim().toLowerCase();
        const chStr = String(item.chapter);
        return chStr.includes(q) || item.title.toLowerCase().includes(q);
      }
      return true;
    });
  }, [truncatedFilter, truncatedSearch]);

  const refreshMidiStatus = async () => {
    try {
      const status = await getMidiStatus();
      setMidiRegisteredCount(status.totalMidis);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refreshMidiStatus();
  }, []);

  const handleClearMidi = async () => {
    if (window.confirm('등록된 모든 반주 MIDI 음원을 삭제하시겠습니까? (악보 및 찬송가 데이터는 유지됩니다)')) {
      await clearAllMidis();
      await refreshMidiStatus();
    }
  };

  const handleSyncToServer = async (forceOverwrite = false) => {
    try {
      setIsSyncingServer(true);
      setSyncStatusMsg(
        forceOverwrite
          ? '1단계: 내 스마트폰에 저장된 모든 악보를 중앙 서버로 강제 전송(덮어쓰기) 중...'
          : '1단계: 내 스마트폰에서 새로 수정/추가된 악보를 중앙 서버로 전송 중...'
      );
      const sheetCount = await syncLocalSheetsToServer((c, t) => {
        setSyncStatusMsg(`1단계: 악보 중앙 서버 전송 중... (${c}/${t}곡)`);
      }, forceOverwrite);

      setSyncStatusMsg('2단계: 브라우저 미디 반주음원을 중앙 서버로 전송 중...');
      const midiCount = await syncLocalMidisToServer((c, t) => {
        setSyncStatusMsg(`2단계: 미디 반주음원 전송 중... (${c}/${t}곡)`);
      });

      await refreshMidiStatus();
      onDataUpdated();

      if (sheetCount > 0 || midiCount > 0) {
        setSyncStatusMsg(
          `성공! 악보 ${sheetCount}곡, 미디 반주 ${midiCount}곡이 중앙 서버에 안전하게 등록되었습니다. 모든 교인의 스마트폰 앱에서 최신 악보가 실시간으로 나타납니다.`
        );
      } else {
        setSyncStatusMsg('모든 악보와 미디 음원이 중앙 서버와 동일한 크기로 동기화되어 있습니다. (내 폰의 악보를 무조건 덮어쓰려면 [내 폰 악보 전체 강제 배포]를 눌러주세요)');
      }
    } catch {
      setSyncStatusMsg('서버 동기화 중 오류가 발생했습니다.');
    } finally {
      setIsSyncingServer(false);
    }
  };

  // Direct Edit specific chapter
  const [directChapterInput, setDirectChapterInput] = useState('');
  const [targetHymnForDirect, setTargetHymnForDirect] = useState<Hymn | null>(null);
  const [directError, setDirectError] = useState<string | null>(null);

  const handleOpenDirectManage = () => {
    const ch = parseInt(directChapterInput.trim(), 10);
    if (isNaN(ch) || ch < 1 || ch > 558) {
      setDirectError('1부터 558 사이의 장 번호를 올바르게 입력해 주세요.');
      return;
    }
    setDirectError(null);
    const existing = hymns.find((h) => h.chapter === ch) || {
      chapter: ch,
      title: `${ch}장`,
      topics: [],
      hasSheet: false,
    };
    setTargetHymnForDirect(existing);
  };

  const fileInputIndexRef = useRef<HTMLInputElement>(null);
  const fileInputZipRef = useRef<HTMLInputElement>(null);

  const handleIndexFileSelected = async (file: File) => {
    try {
      setIndexError(null);
      setIndexStatus('목차 파일을 분석하는 중...');
      const buffer = await file.arrayBuffer();

      let text = '';
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
      } catch {
        try {
          text = new TextDecoder('euc-kr').decode(buffer);
        } catch {
          text = new TextDecoder('utf-8').decode(buffer);
        }
      }

      await processRawIndexText(text);
    } catch (err) {
      console.error('목차 파일 처리 실패:', err);
      setIndexError('목차 파일을 읽는 도중 오류가 발생했습니다.');
      setIndexStatus(null);
    }
  };

  const processRawIndexText = async (text: string) => {
    const existingMap = new Map<number, Hymn>();
    for (const h of hymns) {
      existingMap.set(h.chapter, h);
    }

    const parsedHymns = parseHymnIndexText(text, existingMap);

    if (parsedHymns.length === 0) {
      setIndexError('유효한 찬송가 목차 데이터를 찾지 못했습니다. 파일 형식(예: 1장 만복의 근원 하나님)을 확인해 주세요.');
      setIndexStatus(null);
      return;
    }

    const sheetKeys = await getAllSheetChapterKeys();
    const sheetKeySet = new Set(sheetKeys);

    const mergedHymns = parsedHymns.map((h) => ({
      ...h,
      hasSheet: sheetKeySet.has(h.chapter),
    }));

    await saveHymns(mergedHymns);
    setIndexStatus(`총 ${mergedHymns.length}곡의 찬송가 목차가 등록/갱신되었습니다.`);
    setIndexError(null);
    onDataUpdated();
  };

  const handleZipFileSelected = async (file: File) => {
    try {
      setIsProcessingZip(true);
      setZipError(null);
      setZipSuccessMsg(null);
      setZipProgress({ current: 0, total: 100, message: 'ZIP 파일을 읽는 중입니다...' });

      // Direct server ZIP upload
      try {
        setZipProgress({ current: 0, total: 100, message: '중앙 서버에 ZIP 악보 업로드 중...' });
        await fetch('/api/sheets/upload-zip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/zip' },
          body: file,
        });
      } catch (err) {
        console.warn('Server direct zip upload error:', err);
      }

      const extracted = await extractGifSheetsFromZip(file, (curr, msg) => {
        setZipProgress({ current: curr, total: 100, message: msg });
      });

      if (extracted.length === 0) {
        throw new Error(
          'ZIP 파일 내에서 인식 가능한 GIF 악보 파일(예: 1.gif, 001.gif, 1장.gif)을 찾지 못했습니다.'
        );
      }

      setZipProgress({
        current: extracted.length,
        total: extracted.length,
        message: `IndexedDB에 ${extracted.length}장의 악보를 영구 저장하는 중...`,
      });

      await saveMultipleSheets(extracted, (saved, total) => {
        setZipProgress({
          current: saved,
          total,
          message: `악보 저장 중... (${saved}/${total}장)`,
        });
      });

      setZipSuccessMsg(
        `총 ${extracted.length}장의 GIF 악보가 등록되어 해당 장 번호와 자동 연결되었습니다.`
      );
      onDataUpdated();
    } catch (err) {
      console.error('ZIP 처리 실패:', err);
      const msg = err instanceof Error ? err.message : 'ZIP 파일 처리 중 오류가 발생했습니다.';
      setZipError(msg);
    } finally {
      setIsProcessingZip(false);
    }
  };

  const handleClearAll = async () => {
    if (
      !window.confirm(
        '등록된 찬송가 목차와 GIF 악보를 모두 삭제하고 앱을 초기 상태로 되돌리시겠습니까?'
      )
    ) {
      return;
    }
    await clearAllData();
    onDataUpdated();
    alert('모든 데이터가 초기화되었습니다.');
  };

  const handleClearIndexOnly = async () => {
    if (
      !window.confirm(
        '등록된 찬송가 목차와 주제 분류만 초기화하시겠습니까? (저장된 GIF 악보는 유지됩니다)'
      )
    ) {
      return;
    }
    await clearTopicsAndHymnsOnly();
    onDataUpdated();
    alert('목차와 분류가 초기화되었습니다.');
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col min-h-screen bg-stone-100 w-full max-w-lg sm:max-w-2xl md:max-w-3xl lg:max-w-4xl mx-auto">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-stone-200 px-4 py-3 flex items-center justify-between">
          <button
            onClick={onBack}
            className="flex items-center space-x-1 py-1.5 pr-3 text-stone-600 hover:text-stone-900 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="text-sm font-medium">처음으로</span>
          </button>
          <h1 className="text-base font-bold text-stone-900">관리자 전용</h1>
          <div className="w-14"></div>
        </header>

        <main className="flex-1 p-6 flex flex-col items-center justify-center text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-800 mb-4">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-stone-900 mb-1">자료 등록 관리자 인증</h2>
          <p className="text-xs text-stone-500 mb-6 leading-relaxed max-w-xs">
            찬송가 목차 및 악보 자료 등록·수정은
            <br />
            관리자 비밀번호로 인증 후 이용하실 수 있습니다.
          </p>

          <AdminPasswordModal
            isOpen={true}
            onClose={onBack}
            onSuccess={() => setIsAdmin(true)}
            title="자료 등록 관리자 인증"
            description="관리자 비밀번호(3247)를 입력해 주세요."
          />
        </main>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-stone-100 w-full max-w-lg sm:max-w-2xl md:max-w-3xl lg:max-w-4xl mx-auto">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-stone-200 px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between">
        <button
          id="btn-back-register"
          onClick={onBack}
          className="flex items-center space-x-1 py-1.5 pr-3 text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
          aria-label="처음으로 돌아가기"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="text-sm font-medium">처음으로</span>
        </button>

        <h1 className="text-sm sm:text-base font-bold text-stone-900">관리자 자료 등록</h1>

        <div className="flex items-center space-x-1.5 sm:space-x-2">
          <span className="hidden sm:inline-block px-2 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded-full">
            관리자 모드
          </span>
          <button
            type="button"
            id="btn-admin-logout"
            onClick={handleLogout}
            className="flex items-center space-x-1 px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-95"
            title="관리자 인증 해제 (로그아웃 및 잠금)"
          >
            <Lock className="w-3.5 h-3.5 text-rose-600" />
            <span>로그아웃</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 space-y-5">
        {/* Admin Security & Device Authentication Status Card */}
        <section className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center space-x-1.5 text-xs font-bold text-stone-700 bg-stone-100 px-2 py-0.5 rounded-md mb-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-700" />
                <span>관리자 보안 & 비밀번호 인증 관리</span>
              </div>
              <h2 className="text-sm sm:text-base font-bold text-stone-900">기기 인증 상태 및 로그아웃</h2>
              <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                현재 이 스마트폰은 관리자(3247)로 <strong>인증된 상태</strong>입니다.
                <br />
                (다른 일반 교인이 앱 링크로 처음 들어올 때는 <strong>비밀번호(3247)를 입력하지 않으면 절대로 접속할 수 없습니다.</strong>)
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center space-x-1 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 active:scale-95 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl transition-all cursor-pointer shadow-xs shrink-0"
              title="관리자 인증을 즉시 해제합니다"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>지금 잠그기 (로그아웃)</span>
            </button>
          </div>

          <div className="pt-2 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <label className="flex items-center space-x-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                id="chk-always-prompt-password"
                checked={alwaysPrompt}
                onChange={(e) => handleToggleAlwaysPrompt(e.target.checked)}
                className="w-4 h-4 rounded border-stone-300 text-amber-800 focus:ring-amber-800 cursor-pointer"
              />
              <span className="text-xs font-semibold text-stone-800">
                접속할 때마다 항상 비밀번호(3247) 묻기
              </span>
            </label>
            <p className="text-[11px] text-stone-400">
              {alwaysPrompt
                ? '🔒 보안 강화: 화면을 다시 열 때마다 비밀번호를 확인합니다.'
                : '🔓 편의 모드: 이 기기에서 관리자 인증이 유지됩니다.'}
            </p>
          </div>
        </section>

        {/* Admin Shared Selection Management Card - Placed at the top */}
        <section className="bg-white rounded-2xl border-2 border-amber-300 p-5 shadow-xs space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <div className="inline-flex items-center space-x-1.5 text-xs font-bold text-amber-900 bg-amber-100/80 px-2 py-0.5 rounded-md mb-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>모든 사용자 공유 찬송가 관리</span>
              </div>
              <h2 className="text-base font-bold text-stone-900">예배 / 모임 찬송가 공유 설정</h2>
              <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                관리자가 선택한 찬송가 목록이 이 앱을 사용하는 모든 교인/성도들의 홈 화면 상단에 실시간으로 표시됩니다.
              </p>
            </div>
          </div>

          {sharedSelection && sharedSelection.isActive && sharedSelection.chapters.length > 0 ? (
            <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between gap-1.5 border-b border-amber-200/60 pb-2">
                <div className="flex items-center space-x-1.5 min-w-0">
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                  <span className="text-xs sm:text-sm font-bold text-amber-950 truncate max-w-[130px] whitespace-nowrap">
                    {sharedSelection.title}
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-amber-800 bg-amber-200/70 px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
                    {sharedSelection.chapters.length}곡 공유 중
                  </span>
                </div>
                {sharedSelection.updatedAt && (
                  <span className="text-[10px] text-stone-500 font-mono whitespace-nowrap shrink-0">
                    {new Date(sharedSelection.updatedAt).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}
                  </span>
                )}
              </div>

              {sharedSelection.notice && (
                <p className="text-xs text-amber-900/80 bg-white/70 p-2 rounded-lg border border-amber-100">
                  {sharedSelection.notice}
                </p>
              )}

              <div className="flex flex-wrap gap-1.5 pt-1">
                {sharedSelection.chapters.map((ch) => {
                  const hymn = hymns.find((h) => h.chapter === ch);
                  return (
                    <span
                      key={ch}
                      className="inline-flex items-center space-x-1 px-2.5 py-1 bg-white border border-amber-300 text-amber-950 rounded-lg text-xs font-medium shadow-2xs"
                    >
                      <span className="font-bold text-amber-800">{ch}장</span>
                      {hymn && <span className="text-stone-700 max-w-[120px] truncate">{hymn.title}</span>}
                    </span>
                  );
                })}
              </div>

              <div className="flex items-center space-x-2 pt-2 border-t border-amber-200/60">
                <button
                  type="button"
                  id="btn-admin-edit-share"
                  onClick={() => setIsShareModalOpen(true)}
                  className="flex-1 bg-amber-800 hover:bg-amber-900 text-white py-2 px-3 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">공유 목록 변경</span>
                </button>
                <button
                  type="button"
                  id="btn-admin-clear-share"
                  onClick={async () => {
                    if (!window.confirm('전체 사용자에게 공유 중인 찬송가 목록을 해제하시겠습니까?')) {
                      return;
                    }
                    try {
                      setIsUnsharing(true);
                      await deleteSharedSelectionFromServer();
                      if (onUpdateSharedSelection) onUpdateSharedSelection(null);
                      alert('공유가 정상적으로 해제되었습니다.');
                    } catch (err) {
                      console.error('공유 해제 오류:', err);
                      alert('공유 해제 중 오류가 발생했습니다.');
                    } finally {
                      setIsUnsharing(false);
                    }
                  }}
                  disabled={isUnsharing}
                  className="bg-white hover:bg-rose-50 text-rose-700 border border-stone-200 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {isUnsharing ? '해제 중...' : '공유 해제'}
                </button>
              </div>
            </div>
          ) : (
            <div className="p-4 bg-stone-50 border border-dashed border-stone-300 rounded-xl text-center space-y-2">
              <p className="text-xs text-stone-500">
                현재 전체 사용자에게 공유 중인 찬송가가 없습니다.
              </p>
              <button
                type="button"
                id="btn-admin-open-share-modal"
                onClick={() => setIsShareModalOpen(true)}
                className="inline-flex items-center space-x-1.5 bg-amber-800 hover:bg-amber-900 text-white py-2 px-4 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>새 찬송가 목록 전체 공유하기</span>
              </button>
            </div>
          )}
        </section>

        {/* Server Sync Card */}
        <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 text-amber-900">
              <RefreshCw className={`w-4 h-4 ${isSyncingServer ? 'animate-spin' : ''}`} />
              <h2 className="text-sm font-bold">일반사용자 공유 주소 동기화 (악보 & 미디 반주)</h2>
            </div>
          </div>
          <p className="text-xs text-stone-600 leading-relaxed">
            브라우저에 등록된 찬송가 악보와 미디 반주음원을 중앙 서버로 전송하여, 다른 기기나 일반사용자 링크로 접속하는 모든 성도들의 스마트폰에서도 악보와 미디 반주가 바로 나타나고 재생되도록 동기화합니다.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              id="btn-sync-to-server"
              onClick={() => handleSyncToServer(false)}
              disabled={isSyncingServer}
              className="bg-amber-800 hover:bg-amber-900 active:scale-[0.99] text-white py-2.5 px-3 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center space-x-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isSyncingServer ? 'animate-spin' : ''}`} />
              <span className="truncate">{isSyncingServer ? '동기화 진행 중...' : '새로 수정된 악보 동기화'}</span>
            </button>
            <button
              type="button"
              id="btn-force-sync-to-server"
              onClick={() => {
                if (window.confirm('내 스마트폰에 저장된 모든 악보를 중앙 서버로 강제 덮어쓰기 전송하시겠습니까?\n이 작업은 319장 등 이어붙여서 수정한 악보를 전체 교인에게 일괄 배포합니다.')) {
                  handleSyncToServer(true);
                }
              }}
              disabled={isSyncingServer}
              className="bg-stone-900 hover:bg-black active:scale-[0.99] text-white py-2.5 px-3 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center space-x-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 shrink-0 text-amber-300" />
              <span className="truncate">내 폰 악보 전체 강제 배포 (교인 전체 반영)</span>
            </button>
          </div>

          {syncStatusMsg && (
            <div className="p-2.5 bg-amber-50 rounded-xl text-xs text-amber-900 border border-amber-200 font-medium">
              {syncStatusMsg}
            </div>
          )}
        </div>

        {/* Truncated & Multi-page Hymns Management Card */}
        <section className="bg-white rounded-2xl border-2 border-orange-300 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <div className="inline-flex items-center space-x-1.5 text-xs font-bold text-orange-950 bg-orange-100 px-2 py-0.5 rounded-md mb-1.5">
                <Music className="w-3.5 h-3.5 text-orange-700" />
                <span>2페이지 분할 및 잘림 의심 찬송가 전수 점검</span>
              </div>
              <h2 className="text-base font-bold text-stone-900">두 장 이상 분할/잘림 의심 찬송가 관리 (총 30곡)</h2>
              <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                원본 통일찬송가 스캔본 중 2페이지로 분할되어 <strong>후렴구가 누락되었거나(319장, 404장 등)</strong>, 악보 1단만 남아 <strong>대부분 잘린 곡(434장, 187장 등)</strong>의 전수 조사 목록입니다.
                아래에서 [악보 등록]을 눌러 한 장으로 이어붙인 이미지를 등록하시면 중앙 서버에 즉시 저장되며, 상단의 [내 폰 악보 전체 강제 배포]를 통해 모든 교인의 스마트폰에 실시간으로 반영됩니다.
              </p>
            </div>
          </div>

          {/* Quick Filter & Search */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1 border-t border-stone-100">
            <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 sm:pb-0 text-xs">
              <button
                type="button"
                onClick={() => setTruncatedFilter('all')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                  truncatedFilter === 'all'
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                전체 (30곡)
              </button>
              <button
                type="button"
                onClick={() => setTruncatedFilter('half')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                  truncatedFilter === 'half'
                    ? 'bg-amber-800 text-white'
                    : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                }`}
              >
                후렴·2페이지 누락 (319장 등 20곡)
              </button>
              <button
                type="button"
                onClick={() => setTruncatedFilter('critical')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                  truncatedFilter === 'critical'
                    ? 'bg-rose-700 text-white'
                    : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                }`}
              >
                대부분 잘림 (434장 등 10곡)
              </button>
            </div>

            <div className="relative">
              <input
                type="text"
                value={truncatedSearch}
                onChange={(e) => setTruncatedSearch(e.target.value)}
                placeholder="장 번호 또는 제목 검색 (예: 319)"
                className="w-full sm:w-56 px-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-800 focus:bg-white"
              />
              {truncatedSearch && (
                <button
                  type="button"
                  onClick={() => setTruncatedSearch('')}
                  className="absolute right-2 top-1.5 text-xs text-stone-400 hover:text-stone-600"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* List of Truncated Hymns */}
          <div className="border border-stone-200 rounded-xl divide-y divide-stone-100 max-h-72 overflow-y-auto bg-stone-50/50">
            {filteredTruncatedHymns.map((item) => (
              <div
                key={item.chapter}
                className="p-2.5 sm:px-3 sm:py-2.5 flex items-center justify-between hover:bg-white transition-colors bg-white gap-2"
              >
                <div className="flex items-center space-x-2 min-w-0">
                  <span
                    className={`font-mono font-bold text-xs px-2 py-0.5 rounded shrink-0 ${
                      item.chapter === 319 || item.chapter === 404 || item.chapter === 434
                        ? 'bg-amber-800 text-white'
                        : 'bg-stone-200 text-stone-800'
                    }`}
                  >
                    {item.chapter}장
                  </span>
                  <div className="min-w-0">
                    <span className="text-xs sm:text-sm font-bold text-stone-900 truncate block">
                      {item.title}
                    </span>
                    <span className="text-[10px] sm:text-[11px] text-stone-500 block truncate">
                      {item.note}
                    </span>
                  </div>
                </div>

                <div className="flex items-center space-x-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const hymn = hymns.find((h) => h.chapter === item.chapter) || {
                        chapter: item.chapter,
                        title: item.title,
                        topics: [],
                        hasSheet: true,
                      };
                      setTargetHymnForDirect(hymn);
                    }}
                    className="px-2.5 py-1.5 bg-amber-800 hover:bg-amber-900 text-white rounded-lg text-xs font-bold transition-all shadow-2xs flex items-center space-x-1 cursor-pointer active:scale-95"
                    title={`${item.chapter}장 악보 등록 및 수정`}
                  >
                    <Upload className="w-3 h-3" />
                    <span>악보 등록/수정</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Database Integrity Check & Sheet Index Recovery */}
        <section className="bg-white rounded-2xl border-2 border-amber-300 p-5 shadow-xs space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <div className="inline-flex items-center space-x-1.5 text-xs font-bold text-amber-900 bg-amber-100/80 px-2 py-0.5 rounded-md mb-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>시스템 점검 & 악보 복원</span>
              </div>
              <h2 className="text-base font-bold text-stone-900">데이터베이스 무결성 확인 및 손상된 악보 인덱스 복구</h2>
              <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                1장부터 558장까지의 찬송가 목차, 제목, 주제 분류 및 중앙 서버 악보 파일과의 매칭 인덱스를 정밀 진단하고, 손상되거나 누락된 악보 연결을 자동 복구합니다.
              </p>
            </div>
          </div>

          <button
            type="button"
            id="btn-run-integrity-check"
            onClick={handleRunIntegrityCheck}
            disabled={isCheckingIntegrity}
            className="w-full bg-amber-800 hover:bg-amber-900 active:scale-[0.99] text-white py-2.5 px-4 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Wrench className={`w-4 h-4 shrink-0 ${isCheckingIntegrity ? 'animate-spin' : ''}`} />
            <span className="truncate">{isCheckingIntegrity ? '무결성 점검 및 인덱스 복구 중...' : '데이터베이스 점검 및 악보 인덱스 복구 실행'}</span>
          </button>

          {integrityError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start space-x-2 text-rose-800 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{integrityError}</span>
            </div>
          )}

          {integrityReport && (
            <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-xl space-y-2.5 text-xs animate-fadeIn">
              <div className="flex items-center justify-between border-b border-stone-200 pb-2">
                <div className="flex items-center space-x-1.5">
                  <CheckCircle2 className={`w-4 h-4 ${integrityReport.isHealthy ? 'text-emerald-600' : 'text-amber-600'}`} />
                  <span className="font-bold text-stone-900">
                    {integrityReport.isHealthy ? '데이터베이스 무결성 100% 정상' : '무결성 점검 및 복구 완료'}
                  </span>
                </div>
                <span className="text-[10px] text-stone-400 font-mono">
                  {new Date(integrityReport.timestamp).toLocaleTimeString('ko-KR')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2 bg-white rounded-lg border border-stone-200">
                  <span className="text-stone-500 block">검사 찬송가</span>
                  <span className="font-bold text-stone-900">{integrityReport.totalHymnsChecked}곡</span>
                </div>
                <div className="p-2 bg-white rounded-lg border border-stone-200">
                  <span className="text-stone-500 block">복구된 인덱스</span>
                  <span className="font-bold text-amber-800">{integrityReport.repairedHymnsCount}건</span>
                </div>
                <div className="p-2 bg-white rounded-lg border border-stone-200">
                  <span className="text-stone-500 block">중앙 서버 악보</span>
                  <span className="font-bold text-stone-900">{integrityReport.serverSheetCount}곡</span>
                </div>
                <div className="p-2 bg-white rounded-lg border border-stone-200">
                  <span className="text-stone-500 block">연결된 악보 총계</span>
                  <span className="font-bold text-emerald-700">{integrityReport.totalAvailableSheets}곡 ({558 - integrityReport.totalAvailableSheets === 0 ? '전곡 연결' : `${558 - integrityReport.totalAvailableSheets}곡 미등록`})</span>
                </div>
              </div>

              {integrityReport.details && integrityReport.details.length > 0 && (
                <div className="space-y-1 pt-1">
                  <span className="text-[11px] font-semibold text-stone-600">진단 및 복구 내역:</span>
                  <ul className="space-y-0.5 text-[11px] text-stone-600">
                    {integrityReport.details.map((d, i) => (
                      <li key={i} className="flex items-start space-x-1.5">
                        <span className="text-amber-800 font-bold">•</span>
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Section 1: 1-Click Standard Tongil Hymns Index */}
        <section className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <div className="inline-flex items-center space-x-1.5 text-xs font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md mb-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>추천 원클릭 적용</span>
              </div>
              <h2 className="text-base font-bold text-stone-900">통일찬송가 558장 표준 목차 적용</h2>
              <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                1장부터 558장까지의 정규 통일찬송가 목차와 12개 주제 분류를 즉시 복원 및 적용합니다.
              </p>
            </div>
          </div>

          <button
            id="btn-apply-standard-tongil"
            onClick={handleApplyStandardTongil}
            disabled={isApplyingStandard}
            className="w-full bg-amber-800 hover:bg-amber-900 active:scale-[0.99] text-white py-2.5 px-4 rounded-xl text-xs font-semibold transition-all shadow-xs flex items-center justify-center space-x-2 disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>{isApplyingStandard ? '목차 적용 중...' : '통일찬송가 558곡 표준 목차 원클릭 적용'}</span>
          </button>

          {standardSuccessMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start space-x-2 text-emerald-800 text-xs leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{standardSuccessMsg}</span>
            </div>
          )}
        </section>

        {/* Section 2: Upload Index File (Custom CSV/TXT) */}
        <section className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-4">
          <div>
            <span className="text-xs font-bold text-stone-400 font-mono">01</span>
            <h2 className="text-base font-bold text-stone-900">목차 파일 개별 등록 (선택사항)</h2>
            <p className="text-xs text-stone-500 mt-1 leading-relaxed">
              직접 작성한 찬송가 목록 파일(CSV, TXT, JSON 등)을 등록하거나 텍스트를 붙여넣을 수 있습니다.
            </p>
          </div>

          {/* Hidden File Input */}
          <input
            type="file"
            ref={fileInputIndexRef}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleIndexFileSelected(file);
            }}
            accept=".txt,.csv,.json,.tsv"
            className="hidden"
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              id="btn-upload-index-file"
              onClick={() => fileInputIndexRef.current?.click()}
              disabled={isProcessingIndex}
              className="w-full bg-stone-900 hover:bg-stone-800 active:scale-[0.99] text-white py-2.5 px-3 rounded-xl text-xs font-medium transition-all shadow-xs flex items-center justify-center space-x-1.5 disabled:opacity-50"
            >
              <FileText className="w-4 h-4" />
              <span>목차 파일 선택</span>
            </button>

            <button
              id="btn-toggle-index-input"
              onClick={() => setShowIndexInput(!showIndexInput)}
              className="w-full bg-stone-100 hover:bg-stone-200 text-stone-700 py-2.5 px-3 rounded-xl text-xs font-medium transition-colors"
            >
              {showIndexInput ? '입력창 닫기' : '직접 텍스트 붙여넣기'}
            </button>
          </div>

          {/* Text Area Input */}
          {showIndexInput && (
            <div className="space-y-2 pt-2">
              <textarea
                id="textarea-index-input"
                rows={5}
                value={rawIndexText}
                onChange={(e) => setRawIndexText(e.target.value)}
                placeholder="예시 형식:&#10;1장 만복의 근원 하나님&#10;2장 찬양 성부 성자 성령&#10;... 또는 1,만복의 근원 하나님"
                className="w-full p-3 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-amber-800 focus:bg-white"
              />
              <button
                id="btn-save-index-text"
                onClick={() => processRawIndexText(rawIndexText)}
                disabled={!rawIndexText.trim() || isProcessingIndex}
                className="w-full bg-stone-800 hover:bg-stone-900 text-white py-2 rounded-xl text-xs font-medium disabled:opacity-40"
              >
                입력한 목차 저장
              </button>
            </div>
          )}

          {indexStatus && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center space-x-2 text-emerald-700 text-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{indexStatus}</span>
            </div>
          )}

          {indexError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center space-x-2 text-rose-700 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{indexError}</span>
            </div>
          )}
        </section>

        {/* Section 3: Upload ZIP Score Files */}
        <section className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-4">
          <div>
            <span className="text-xs font-bold text-stone-400 font-mono">02</span>
            <h2 className="text-base font-bold text-stone-900">GIF 악보 압축파일(ZIP) 일괄 등록</h2>
            <p className="text-xs text-stone-500 mt-1 leading-relaxed">
              찬송가 악보 GIF 파일들(예: 001.gif ~ 558.gif)이 포함된 ZIP 파일을 선택하시면 번호를 자동으로 인식하여 저장합니다.
            </p>
          </div>

          <input
            type="file"
            ref={fileInputZipRef}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleZipFileSelected(file);
            }}
            accept=".zip,application/zip,application/x-zip-compressed"
            className="hidden"
          />

          <button
            id="btn-upload-zip-file"
            onClick={() => fileInputZipRef.current?.click()}
            disabled={isProcessingZip}
            className="w-full bg-amber-800 hover:bg-amber-900 active:scale-[0.99] text-white py-3 px-4 rounded-xl text-sm font-semibold transition-all shadow-xs flex items-center justify-center space-x-2 disabled:opacity-50"
          >
            <FileArchive className="w-4 h-4" />
            <span>{isProcessingZip ? 'ZIP 악보 추출 및 저장 중...' : 'GIF 악보 ZIP 파일 선택 및 등록'}</span>
          </button>

          {isProcessingZip && (
            <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2">
              <div className="flex justify-between text-xs text-amber-900 font-medium">
                <span>{zipProgress.message}</span>
                <span className="font-mono">{zipProgress.current}</span>
              </div>
              <div className="w-full bg-amber-200/50 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-amber-800 h-2 transition-all duration-200"
                  style={{
                    width: `${
                      zipProgress.total > 0
                        ? Math.min(100, Math.round((zipProgress.current / zipProgress.total) * 100))
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {zipSuccessMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center space-x-2 text-emerald-700 text-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{zipSuccessMsg}</span>
            </div>
          )}

          {zipError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center space-x-2 text-rose-700 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{zipError}</span>
            </div>
          )}
        </section>

        {/* Section 4: Direct Single Hymn Edit */}
        <section className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-3">
          <div>
            <span className="text-xs font-bold text-stone-400 font-mono">03</span>
            <h2 className="text-base font-bold text-stone-900">개별 장 악보/제목 즉시 수정</h2>
            <p className="text-xs text-stone-500 mt-1 leading-relaxed">
              특정 장 번호를 입력하여 해당 곡의 악보 이미지를 직접 등록하거나 제목을 변경할 수 있습니다.
            </p>
          </div>

          <div className="flex space-x-2">
            <div className="relative flex-1">
              <input
                id="input-direct-chapter"
                type="number"
                min="1"
                max="558"
                placeholder="장 번호 (예: 452)"
                value={directChapterInput}
                onChange={(e) => setDirectChapterInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleOpenDirectManage();
                }}
                className="w-full pl-3.5 pr-8 h-11 bg-stone-50 border border-stone-300 rounded-xl text-sm leading-normal text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-700 focus:bg-white font-mono"
              />
              <span className="absolute inset-y-0 right-0 pr-3 flex items-center text-xs text-stone-400 pointer-events-none">
                장
              </span>
            </div>
            <button
              type="button"
              id="btn-open-direct-manage"
              onClick={handleOpenDirectManage}
              className="bg-amber-800 hover:bg-amber-900 text-white h-11 px-4 rounded-xl text-xs font-bold transition-colors shadow-xs shrink-0 whitespace-nowrap"
            >
              해당 장 편집 열기
            </button>
          </div>

          {directError && (
            <p className="text-xs text-rose-600 font-medium flex items-center space-x-1">
              <AlertCircle className="w-3.5 h-3.5 mr-1 shrink-0" />
              <span>{directError}</span>
            </p>
          )}

          <p className="text-[11px] text-stone-400 leading-relaxed">
            * [장별 찬송가] 목록에서도 각 곡 우측의 톱니바퀴 아이콘을 누르면 동일하게 개별 장을 편집할 수 있습니다.
          </p>
        </section>

        {/* Section: Background Solid Color Settings (Admin Only) */}
        <section className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5 text-stone-900">
              <div className="w-8 h-8 rounded-xl bg-amber-800 text-white flex items-center justify-center shadow-xs">
                <Palette className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold">배경 단색 컬러 설정 (관리자 전용)</h2>
                <p className="text-xs text-stone-500">홈 화면 전체 배경을 원하는 단색으로 설정합니다.</p>
              </div>
            </div>
            {(() => {
              const currentTheme = getThemeById(currentThemeId);
              return (
                <div className="flex items-center space-x-2">
                  <div
                    className="w-5 h-5 rounded-full border border-stone-300 shadow-2xs"
                    style={{ backgroundColor: currentTheme.colorCode }}
                    title={currentTheme.name}
                  />
                  <span className="text-xs font-semibold text-stone-700 hidden sm:inline">
                    {currentTheme.name}
                  </span>
                </div>
              );
            })()}
          </div>

          <p className="text-xs text-stone-600 leading-relaxed">
            기존 글라데이션 대신 눈이 편안하고 깔끔한 16가지 단색 배경(따뜻한 톤, 차분한 톤, 파스텔 톤, 심플 톤) 중에서 선택할 수 있습니다.
          </p>

          <button
            type="button"
            id="btn-open-color-settings-admin"
            onClick={() => setIsColorModalOpen(true)}
            className="w-full py-2.5 px-4 rounded-xl border border-amber-800 text-amber-900 bg-amber-50/60 hover:bg-amber-100 font-semibold text-xs active:scale-98 transition-all flex items-center justify-center space-x-2"
          >
            <Palette className="w-4 h-4 text-amber-800" />
            <span>배경 단색 컬러 선택창 열기 (16가지 컬러)</span>
          </button>
        </section>

        {/* Section: MIDI Accompaniment (반주 음원 ZIP 등록) */}
        <section className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center space-x-2.5 text-stone-900">
              <div className="w-8 h-8 rounded-xl bg-amber-800 text-white flex items-center justify-center shadow-xs">
                <Music className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold">반주 MIDI 음원 관리 (558곡)</h2>
                <p className="text-xs text-stone-500">
                  ZIP 파일(001.mid~558.mid)을 등록하여 각 찬송가 악보에서 피아노 반주를 재생합니다.
                </p>
              </div>
            </div>
            <div className="self-start sm:self-auto">
              {midiRegisteredCount === 558 ? (
                <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>558곡 등록됨 ✓</span>
                </span>
              ) : midiRegisteredCount > 0 ? (
                <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-bold text-xs">
                  <span>{midiRegisteredCount}곡 등록됨 ({558 - midiRegisteredCount}곡 없음)</span>
                </span>
              ) : (
                <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-stone-100 border border-stone-200 text-stone-500 font-medium text-xs">
                  <span>미등록 (0곡)</span>
                </span>
              )}
            </div>
          </div>

          <p className="text-xs text-stone-600 leading-relaxed">
            별도 서버 업로드 없이 앱 내부에서 ZIP을 직접 해제하여 1~558장과 자동 매칭되며, 브라우저에 안전하게 저장되어 오프라인에서도 사용할 수 있습니다.
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
            <button
              type="button"
              id="btn-open-midi-zip-modal"
              onClick={() => setIsMidiModalOpen(true)}
              className="w-full sm:flex-1 py-2.5 px-4 rounded-xl bg-amber-800 hover:bg-amber-900 text-white font-bold text-xs active:scale-98 transition-all flex items-center justify-center space-x-2 shadow-xs cursor-pointer"
            >
              <Music className="w-4 h-4" />
              <span>[ 반주 MIDI ZIP 등록 ]</span>
            </button>

            {midiRegisteredCount > 0 && (
              <button
                type="button"
                id="btn-clear-midi-sound"
                onClick={handleClearMidi}
                className="w-full sm:w-auto py-2.5 px-3 rounded-xl border border-stone-200 hover:border-rose-300 hover:bg-rose-50 text-stone-500 hover:text-rose-700 text-xs font-medium transition-all"
              >
                음원 초기화
              </button>
            )}
          </div>
        </section>

        {/* Section 4-2: Unified Full Source Code HTML */}
        <section className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3">
          <div className="flex items-start space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-stone-800 text-amber-300 flex items-center justify-center shadow-xs shrink-0">
              <Code2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-stone-900">전체 소스코드 통합 HTML (백업·복사)</h2>
              <p className="text-xs text-stone-500 mt-0.5 leading-relaxed">
                프로젝트 전체 코드를 하나로 합쳐서 한 번에 복사하거나 HTML/텍스트 파일로 저장할 수 있습니다.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
            <a
              id="link-open-full-code-html"
              href="/full-code.html"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:flex-1 py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs active:scale-98 transition-all flex items-center justify-center space-x-2 shadow-xs"
            >
              <ExternalLink className="w-4 h-4 text-amber-300" />
              <span>전체 코드 통합 HTML 열기 (/full-code.html)</span>
            </a>

            <button
              type="button"
              id="btn-copy-full-code-direct"
              onClick={handleCopyFullCode}
              disabled={isCopyingFullCode}
              className="w-full sm:w-auto py-2.5 px-4 rounded-xl bg-amber-800 hover:bg-amber-900 text-white font-bold text-xs active:scale-98 transition-all flex items-center justify-center space-x-1.5 shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{isCopyingFullCode ? '불러오는 중...' : '전체 코드 바로 복사'}</span>
            </button>
          </div>

          {fullCodeFeedback && (
            <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              {fullCodeFeedback}
            </p>
          )}
        </section>

        {/* Section 5: Reset & Cleanup */}
        <section className="pt-4 border-t border-stone-200 space-y-2">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
            <button
              id="btn-clear-index-only"
              onClick={handleClearIndexOnly}
              className="w-full sm:w-auto inline-flex items-center justify-center space-x-1.5 text-xs text-stone-500 hover:text-amber-800 hover:bg-stone-200/50 transition-colors py-2 px-3.5 rounded-xl"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>목차 및 주제별 분류 내용 삭제·초기화</span>
            </button>

            <button
              id="btn-clear-all-data"
              onClick={handleClearAll}
              className="w-full sm:w-auto inline-flex items-center justify-center space-x-1.5 text-xs text-stone-500 hover:text-rose-600 hover:bg-stone-200/50 transition-colors py-2 px-3.5 rounded-xl"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>등록된 자료 전체 초기화 (악보 포함)</span>
            </button>
          </div>
          <p className="text-[11px] text-stone-400 text-center">
            * '목차 및 주제별 분류 삭제·초기화' 시 업로드된 GIF 악보는 안전하게 유지됩니다.
          </p>
        </section>
      </main>

      {/* Direct Manage Modal */}
      {targetHymnForDirect && (
        <SingleSheetUploadModal
          hymn={targetHymnForDirect}
          isOpen={!!targetHymnForDirect}
          onClose={() => setTargetHymnForDirect(null)}
          onUpdated={onDataUpdated}
        />
      )}

      {/* Admin Color Settings Modal */}
      <ColorSettingsModal
        isOpen={isColorModalOpen}
        onClose={() => setIsColorModalOpen(false)}
        currentThemeId={currentThemeId}
        onSelectTheme={onSelectTheme}
      />

      {/* Admin Midi ZIP Upload Modal */}
      <MidiZipUploadModal
        isOpen={isMidiModalOpen}
        onClose={() => setIsMidiModalOpen(false)}
        onMidiUpdated={() => {
          refreshMidiStatus();
          onDataUpdated();
        }}
      />

      {/* Admin Share Selection Modal */}
      <ShareSelectionModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        hymns={hymns}
        initialChapters={
          sharedSelection?.chapters && sharedSelection.chapters.length > 0
            ? sharedSelection.chapters
            : selectedChapters
        }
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
