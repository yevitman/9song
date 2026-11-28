import React, { useState, useRef } from 'react';
import { X, Upload, Trash2, CheckCircle2, AlertCircle, FileImage, PenLine } from 'lucide-react';
import { Hymn } from '../types';
import { saveSheet, deleteSheet, updateHymnTitle, getSheet } from '../services/db';
import { isAdminAuthenticated, AdminPasswordModal } from './AdminPasswordModal';

interface SingleSheetUploadModalProps {
  hymn: Hymn;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: () => void;
}

export const SingleSheetUploadModal: React.FC<SingleSheetUploadModalProps> = ({
  hymn,
  isOpen,
  onClose,
  onUpdated,
}) => {
  const [isAdmin, setIsAdmin] = useState(() => isAdminAuthenticated());
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [titleInput, setTitleInput] = useState(hymn.title);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setTitleInput(hymn.title);
    setSelectedFile(null);
    setError(null);
    setSuccessMsg(null);

    let active = true;
    async function loadCurrent() {
      try {
        const blob = await getSheet(hymn.chapter);
        if (blob && active) {
          setPreviewUrl(URL.createObjectURL(blob));
        } else if (active) {
          setPreviewUrl(null);
        }
      } catch {
        if (active) setPreviewUrl(null);
      }
    }
    if (isOpen) {
      loadCurrent();
    }
    return () => {
      active = false;
    };
  }, [hymn, isOpen]);

  if (!isOpen) return null;

  if (!isAdmin) {
    return (
      <AdminPasswordModal
        isOpen={isOpen}
        onClose={onClose}
        onSuccess={() => setIsAdmin(true)}
        title={`${hymn.chapter}장 악보 및 제목 관리`}
        description="악보 등록·수정 및 제목 변경은 관리자 비밀번호(3247) 확인 후 가능합니다."
      />
    );
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const isImage =
      file.type.startsWith('image/') ||
      lowerName.endsWith('.gif') ||
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg');

    if (!isImage) {
      setError('악보 파일은 이미지 형식(.gif, .png, .jpg)만 지원합니다.');
      return;
    }

    setError(null);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSuccessMsg(null);

    try {
      if (titleInput.trim() !== hymn.title) {
        await updateHymnTitle(hymn.chapter, titleInput.trim());
      }

      if (selectedFile) {
        const result = await saveSheet(hymn.chapter, selectedFile);
        if (result.serverSynced) {
          setSuccessMsg('악보가 저장되었으며 중앙 서버에 즉시 등록되어 모든 교인의 스마트폰에 실시간 반영됩니다.');
        } else {
          setSuccessMsg(`내 기기에 저장되었습니다. 서버 전송 오류: ${result.error || '네트워크 상태 확인 필요'} (관리자 메뉴에서 [내 폰 악보 전체 강제 배포]로 전송 가능)`);
        }
      } else {
        setSuccessMsg('찬송가 정보가 성공적으로 변경되었습니다.');
      }

      onUpdated();
      setTimeout(() => {
        onClose();
      }, 1600);
    } catch (err) {
      console.error(err);
      setError('저장 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`${hymn.chapter}장의 악보 파일을 삭제하시겠습니까?`)) {
      return;
    }

    setSaving(true);
    try {
      await deleteSheet(hymn.chapter);
      setPreviewUrl(null);
      setSelectedFile(null);
      setSuccessMsg('악보가 삭제되었습니다.');
      onUpdated();
      setTimeout(() => {
        onClose();
      }, 800);
    } catch (err) {
      console.error(err);
      setError('삭제 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border border-stone-200 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100 shrink-0">
          <div className="flex items-center space-x-2">
            <span className="font-bold text-amber-800 font-mono text-base">{hymn.chapter}장</span>
            <span className="font-bold text-stone-900 text-sm truncate max-w-[200px]">{hymn.title}</span>
          </div>
          <button
            id="btn-close-single-modal"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 p-1 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Title Edit */}
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5 flex items-center">
              <PenLine className="w-3.5 h-3.5 mr-1 text-stone-500" />
              찬송가 제목 수정
            </label>
            <input
              id="input-edit-hymn-title"
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-800 focus:bg-white"
            />
          </div>

          {/* Sheet Image Area */}
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5 flex items-center">
              <FileImage className="w-3.5 h-3.5 mr-1 text-stone-500" />
              악보 이미지 파일 (GIF, PNG, JPG) ({hymn.hasSheet || previewUrl ? '등록됨' : '미등록'})
            </label>

            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-stone-200 hover:border-amber-700 rounded-xl p-4 text-center cursor-pointer transition-colors bg-stone-50 hover:bg-amber-50/30 group"
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept=".gif,.png,.jpg,.jpeg,image/*"
                className="hidden"
              />

              {previewUrl ? (
                <div className="space-y-2">
                  <div className="max-h-48 overflow-hidden rounded-lg border border-stone-200 bg-white flex items-center justify-center p-2">
                    <img
                      src={previewUrl}
                      alt={`${hymn.chapter}장 악보`}
                      className="max-h-44 w-auto object-contain"
                    />
                  </div>
                  <p className="text-[11px] text-stone-500 group-hover:text-amber-800 whitespace-nowrap truncate">
                    클릭하여 다른 GIF 파일로 변경
                  </p>
                </div>
              ) : (
                <div className="py-6 flex flex-col items-center">
                  <Upload className="w-8 h-8 text-stone-400 group-hover:text-amber-800 mb-2 transition-colors" />
                  <p className="text-xs font-medium text-stone-700 mb-0.5 whitespace-nowrap">GIF 악보 파일 선택</p>
                  <p className="text-[11px] text-stone-400 whitespace-nowrap truncate">클릭하여 {hymn.chapter}장의 GIF 악보를 업로드하세요</p>
                </div>
              )}
            </div>
          </div>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center space-x-2 text-rose-700 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center space-x-2 text-emerald-700 text-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 bg-stone-50 border-t border-stone-100 flex items-center justify-between shrink-0">
          <div>
            {hymn.hasSheet && (
              <button
                type="button"
                id="btn-delete-sheet"
                onClick={handleDelete}
                disabled={saving}
                className="inline-flex items-center space-x-1 text-xs text-rose-600 hover:text-rose-700 py-2 px-3 rounded-lg hover:bg-rose-50 transition-colors font-medium"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>악보 삭제</span>
              </button>
            )}
          </div>

          <div className="flex space-x-2">
            <button
              type="button"
              id="btn-cancel-single-modal"
              onClick={onClose}
              disabled={saving}
              className="py-2 px-3.5 rounded-xl border border-stone-200 text-stone-600 text-xs font-medium hover:bg-white transition-colors"
            >
              취소
            </button>
            <button
              type="button"
              id="btn-save-single-sheet"
              onClick={handleSave}
              disabled={saving}
              className="py-2 px-4 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold shadow-xs disabled:opacity-50 transition-colors"
            >
              {saving ? '저장 중...' : '저장 완료'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
