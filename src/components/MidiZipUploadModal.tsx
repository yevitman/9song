import React, { useState, useRef } from 'react';
import {
  Music,
  Upload,
  X,
  CheckCircle2,
  AlertTriangle,
  FileArchive,
  RefreshCw,
  Info,
} from 'lucide-react';
import {
  parseMidiZipFile,
  MidiZipAnalysisResult,
} from '../services/midiZipParser';
import {
  saveMultipleMidiFiles,
  getMidiStatus,
  clearAllMidis,
} from '../services/midiDb';

interface MidiZipUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMidiUpdated: () => void;
}

export const MidiZipUploadModal: React.FC<MidiZipUploadModalProps> = ({
  isOpen,
  onClose,
  onMidiUpdated,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string>('');
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [analysisResult, setAnalysisResult] = useState<MidiZipAnalysisResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setSaveSuccessMsg(null);
    setAnalysisResult(null);
    setIsProcessing(true);
    setProgressPercent(0);
    setProgressMsg('ZIP 파일 분석 준비 중...');

    try {
      const result = await parseMidiZipFile(file, (percent, currentFile) => {
        setProgressPercent(percent);
        setProgressMsg(`MIDI 파일 분석 중: ${currentFile} (${percent}%)`);
      });

      if (result.matchedList.length === 0) {
        setErrorMsg('선택한 ZIP 파일 내에 인식 가능한 MIDI 파일(001.mid~558.mid)을 찾을 수 없습니다.');
        setIsProcessing(false);
        return;
      }

      setAnalysisResult(result);
      setIsProcessing(false);
      setIsSaving(true);
      setProgressMsg('IndexedDB에 찬송가 장별 MIDI 저장 중...');

      // Save all matched items to IndexedDB
      const recordsToSave = result.matchedList.map((item) => ({
        chapter: item.chapter,
        filename: item.filename,
        data: item.data,
      }));

      await saveMultipleMidiFiles(recordsToSave, (saved, total) => {
        const pct = Math.round((saved / total) * 100);
        setProgressPercent(pct);
        setProgressMsg(`장별 MIDI 저장 중: ${saved} / ${total}곡 (${pct}%)`);
      });

      setIsSaving(false);
      setSaveSuccessMsg(`총 ${result.matchedList.length}곡의 MIDI 반주가 성공적으로 등록되었습니다.`);
      onMidiUpdated();
    } catch (err: any) {
      console.error('ZIP 처리 실패:', err);
      setErrorMsg(`ZIP 파일 처리 중 오류가 발생했습니다: ${err.message || err}`);
      setIsProcessing(false);
      setIsSaving(false);
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleTriggerInput = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-stone-200 flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100 bg-stone-50">
          <div className="flex items-center space-x-2.5 text-stone-900">
            <div className="w-9 h-9 rounded-xl bg-amber-800 text-white flex items-center justify-center shadow-xs">
              <Music className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-sm text-stone-900 whitespace-nowrap">반주 MIDI ZIP 등록</h2>
              <p className="text-[11px] text-stone-500 whitespace-nowrap truncate">
                1~558장 MIDI 압축 ZIP 파일을 장 번호와 자동 매칭하여 등록합니다
              </p>
            </div>
          </div>
          <button
            id="btn-close-midi-zip-modal"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 p-1.5 rounded-lg hover:bg-stone-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip,application/zip,application/x-zip-compressed"
            onChange={handleFileSelect}
            className="hidden"
            id="midi-zip-file-input"
          />

          {/* Upload Area Button */}
          {!isProcessing && !isSaving && (
            <div
              onClick={handleTriggerInput}
              className="border-2 border-dashed border-amber-300 hover:border-amber-600 bg-amber-50/40 hover:bg-amber-50/80 rounded-2xl p-5 text-center cursor-pointer transition-all group active:scale-[0.99]"
            >
              <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform shadow-2xs">
                <FileArchive className="w-6 h-6" />
              </div>
              <div className="font-bold text-sm text-stone-900 mb-1">
                [ 반주 MIDI ZIP 등록 ]
              </div>
              <p className="text-[11px] text-stone-500 mb-2">
                스마트폰 또는 PC에서 MIDI 압축 파일(.zip)을 선택하세요
              </p>
              <div className="inline-flex items-center space-x-1 px-3 py-1 rounded-full bg-white border border-amber-200 text-amber-900 font-semibold text-[11px] shadow-2xs">
                <Upload className="w-3.5 h-3.5" />
                <span>ZIP 파일 선택하기</span>
              </div>
            </div>
          )}

          {/* Guidelines Notice */}
          <div className="bg-stone-50 rounded-xl p-3.5 border border-stone-200 text-stone-600 space-y-1.5 leading-relaxed">
            <div className="flex items-center space-x-1.5 font-bold text-stone-800 text-[11px]">
              <Info className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span>자동 매칭 규칙 및 유의사항</span>
            </div>
            <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-stone-500">
              <li>ZIP 내부의 모든 폴더를 검색하여 <code className="text-amber-800 font-mono">.mid</code> 또는 <code className="text-amber-800 font-mono">.midi</code> 파일을 자동 수집합니다.</li>
              <li>파일명 숫자(예: <code className="text-amber-800 font-mono">001.mid</code>, <code className="text-amber-800 font-mono">010.mid</code>, <code className="text-amber-800 font-mono">558.mid</code>)를 기준으로 찬송가 장 번호와 1:1 자동 매칭됩니다.</li>
              <li>별도 서버 전송 없이 브라우저 내부에 안전하게 저장되어 오프라인에서도 사용할 수 있습니다.</li>
              <li>새로운 ZIP을 등록하면 기존 MIDI 음원만 교체되며, 악보와 가사는 그대로 유지됩니다.</li>
            </ul>
          </div>

          {/* Progress Indicator */}
          {(isProcessing || isSaving) && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-center space-y-2.5 animate-pulse">
              <RefreshCw className="w-6 h-6 text-amber-800 animate-spin mx-auto" />
              <div className="font-bold text-xs text-amber-900">{progressMsg}</div>
              <div className="w-full bg-amber-200 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-amber-800 h-2 rounded-full transition-all duration-200"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Error Message */}
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start space-x-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">{errorMsg}</div>
            </div>
          )}

          {/* Success Message Banner */}
          {saveSuccessMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center space-x-2 font-bold shadow-2xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{saveSuccessMsg}</span>
            </div>
          )}

          {/* Analysis Results View */}
          {analysisResult && (
            <div className="space-y-3 pt-2 border-t border-stone-200">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-stone-900 text-xs flex items-center space-x-1.5">
                  <Music className="w-3.5 h-3.5 text-amber-800" />
                  <span>MIDI 음원 등록 및 매칭 결과</span>
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                  {analysisResult.successCount}곡 성공 / 총 {analysisResult.totalMidiFilesFound}개 파일
                </span>
              </div>

              {/* Matched Hymns List Box */}
              <div className="border border-stone-200 rounded-xl overflow-hidden bg-stone-50">
                <div className="bg-stone-100 px-3 py-1.5 text-[11px] font-bold text-stone-700 border-b border-stone-200 flex justify-between">
                  <span>매칭된 찬송가 목록</span>
                  <span>{analysisResult.matchedList.length}곡</span>
                </div>
                <div className="max-h-48 overflow-y-auto divide-y divide-stone-200/60 font-mono text-[11px] bg-white">
                  {analysisResult.matchedList.map((item) => (
                    <div
                      key={item.chapter}
                      className="px-3 py-1.5 flex items-center justify-between hover:bg-stone-50"
                    >
                      <span className="text-stone-500 font-semibold truncate">
                        {item.filename}
                      </span>
                      <span className="text-stone-400 mx-1">→</span>
                      <span className="font-sans font-medium text-stone-900 truncate flex-1 text-left">
                        {item.chapter}장 {item.hymnTitle}
                      </span>
                      <span className="text-emerald-600 font-bold ml-2 shrink-0">✓</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Duplicate List if any */}
              {analysisResult.duplicatesList.length > 0 && (
                <div className="border border-amber-200 bg-amber-50/50 rounded-xl p-3 space-y-1.5">
                  <div className="font-bold text-amber-900 text-[11px] flex items-center space-x-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    <span>중복 파일 ({analysisResult.duplicatesList.length}개)</span>
                  </div>
                  <p className="text-[10px] text-amber-700">
                    * 동일 장 번호가 중복 발견되어 첫 번째 파일이 등록되었습니다.
                  </p>
                  <div className="max-h-24 overflow-y-auto font-mono text-[10px] space-y-0.5 text-amber-900">
                    {analysisResult.duplicatesList.map((dup, idx) => (
                      <div key={idx}>
                        - {dup.filename} ({dup.chapter}장 이미 {dup.originalFilename} 등록됨)
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Unmatched List if any */}
              {analysisResult.unmatchedList.length > 0 && (
                <div className="border border-rose-200 bg-rose-50/50 rounded-xl p-3 space-y-1.5">
                  <div className="font-bold text-rose-900 text-[11px] flex items-center space-x-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                    <span>매칭 실패 ({analysisResult.unmatchedList.length}개)</span>
                  </div>
                  <div className="max-h-24 overflow-y-auto font-mono text-[10px] space-y-0.5 text-rose-800">
                    {analysisResult.unmatchedList.map((unm, idx) => (
                      <div key={idx}>
                        - {unm.filename} ({unm.reason})
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Missing Chapters Count */}
              {analysisResult.missingChapters.length > 0 && (
                <div className="p-2.5 rounded-xl bg-stone-100 text-stone-600 text-[11px] flex items-center justify-between">
                  <span>미포함 찬송가: {analysisResult.missingChapters.length}곡</span>
                  <span className="text-[10px] text-stone-400">
                    (예: {analysisResult.missingChapters.slice(0, 5).join(', ')}장 등)
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-stone-100 bg-stone-50">
          {analysisResult ? (
            <button
              type="button"
              onClick={handleTriggerInput}
              className="text-stone-600 hover:text-stone-900 text-xs font-semibold py-2 px-3 rounded-xl border border-stone-200 hover:bg-white transition-all"
            >
              다른 ZIP으로 재등록
            </button>
          ) : (
            <div />
          )}
          <button
            type="button"
            id="btn-confirm-midi-zip"
            onClick={onClose}
            className="py-2 px-5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold active:scale-98 transition-all shadow-xs"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};
