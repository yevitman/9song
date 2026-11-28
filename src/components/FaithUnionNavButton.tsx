import React, { useEffect, useState } from 'react';
import { ExternalLink, Minus, Plus, ShieldCheck } from 'lucide-react';

export const FAITH_UNION_URL = 'https://ais-pre-z3moqq4jqzs7grngmjuce7-521002217506.asia-northeast1.run.app/';

const UI_SCALE_STORAGE_KEY = 'hymn_ui_scale_percent';

function getStoredUiScale(): number {
  try {
    const saved = localStorage.getItem(UI_SCALE_STORAGE_KEY);
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed >= 75 && parsed <= 140) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return 100;
}

function applyUiScaleToDocument(percent: number) {
  if (typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--user-ui-scale', (percent / 100).toFixed(2));
  }
}

interface FaithUnionNavButtonProps {
  className?: string;
  variant?: 'bar' | 'button';
  onOpenAdmin?: () => void;
  isCurrentAdmin?: boolean;
}

export const FaithUnionNavButton: React.FC<FaithUnionNavButtonProps> = ({
  className = '',
  variant = 'button',
  onOpenAdmin,
  isCurrentAdmin = false,
}) => {
  const [scalePercent, setScalePercent] = useState<number>(() => getStoredUiScale());

  useEffect(() => {
    applyUiScaleToDocument(scalePercent);
    try {
      localStorage.setItem(UI_SCALE_STORAGE_KEY, String(scalePercent));
    } catch {
      // ignore
    }
  }, [scalePercent]);

  useEffect(() => {
    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<number>;
      if (custom.detail) {
        setScalePercent(custom.detail);
      }
    };
    window.addEventListener('ui-scale-change', handleSync);
    return () => window.removeEventListener('ui-scale-change', handleSync);
  }, []);

  const updateScale = (next: number) => {
    const clamped = Math.max(75, Math.min(140, next));
    setScalePercent(clamped);
    applyUiScaleToDocument(clamped);
    try {
      localStorage.setItem(UI_SCALE_STORAGE_KEY, String(clamped));
      window.dispatchEvent(new CustomEvent('ui-scale-change', { detail: clamped }));
    } catch {
      // ignore
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Normal anchor navigation to allow native handling, but test window.open fallback
    try {
      const opened = window.open(FAITH_UNION_URL, '_blank', 'noopener,noreferrer');
      if (opened) {
        e.preventDefault();
      }
    } catch {
      // Allow default <a> click navigation
    }
  };

  if (variant === 'bar') {
    return (
      <div
        id="common-faith-union-nav-area"
        className={`sticky top-0 z-[60] bg-stone-900 text-white shadow-sm border-b border-stone-800 ${className}`}
      >
        <div className="w-full max-w-lg sm:max-w-2xl md:max-w-3xl lg:max-w-4xl mx-auto px-2.5 sm:px-5 py-1.5 sm:py-2 flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center space-x-1.5 sm:space-x-2 min-w-0">
            <span className="text-xs sm:text-sm font-bold text-stone-200 tracking-tight whitespace-nowrap">
              구찬송가
            </span>

            {/* Global Screen Size Adjuster for Phone / Tablet */}
            <div
              className="inline-flex items-center bg-stone-800 border border-stone-700 rounded-lg p-0.5 text-stone-200 shrink-0"
              title="화면 글자 및 크기 조절"
            >
              <button
                type="button"
                id="btn-ui-scale-down"
                onClick={() => updateScale(scalePercent - 10)}
                className="p-1 hover:bg-stone-700 active:scale-90 rounded text-stone-300 hover:text-white transition-all cursor-pointer"
                title="화면 작게"
                aria-label="화면 작게"
              >
                <Minus className="w-3 h-3" />
              </button>
              <button
                type="button"
                id="btn-ui-scale-reset"
                onClick={() => updateScale(100)}
                className="px-1 text-[0.65rem] sm:text-[0.68rem] font-mono font-bold text-amber-300 hover:text-amber-200 transition-colors cursor-pointer whitespace-nowrap"
                title="기본 크기로 초기화"
              >
                {scalePercent}%
              </button>
              <button
                type="button"
                id="btn-ui-scale-up"
                onClick={() => updateScale(scalePercent + 10)}
                className="p-1 hover:bg-stone-700 active:scale-90 rounded text-stone-300 hover:text-white transition-all cursor-pointer"
                title="화면 크게"
                aria-label="화면 크게"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
            {onOpenAdmin && (
              <button
                type="button"
                id="btn-global-nav-admin"
                onClick={onOpenAdmin}
                className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap active:scale-95 shadow-xs ${
                  isCurrentAdmin
                    ? 'bg-amber-600 text-white border border-amber-400 ring-2 ring-amber-400/50'
                    : 'bg-amber-800/90 hover:bg-amber-700 text-amber-100 hover:text-white border border-amber-600/80'
                }`}
                title="관리자 접속 (비밀번호: 3247 - 악보 배포 및 자료 관리)"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>관리자</span>
              </button>
            )}

            <a
              id="btn-faith-union-nav-bar"
              href={FAITH_UNION_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleClick}
              className="inline-flex items-center space-x-1 bg-stone-800 hover:bg-stone-700 active:scale-98 text-stone-200 hover:text-white text-xs font-semibold px-2 sm:px-2.5 py-1 rounded-lg border border-stone-700 shadow-xs transition-all whitespace-nowrap shrink-0"
              title="페이스유니온 성경공부 게시판으로 이동"
            >
              <span>페이스유니온</span>
              <ExternalLink className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-stone-400" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <a
      id="btn-faith-union-nav"
      href={FAITH_UNION_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      className={`inline-flex items-center space-x-1 bg-amber-700 hover:bg-amber-600 active:scale-98 text-white text-xs font-bold px-2.5 py-1.5 rounded-lg shadow-xs transition-all whitespace-nowrap ${className}`}
      title="페이스유니온 성경공부 게시판으로 이동"
    >
      <span>페이스유니온 성경공부</span>
      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
    </a>
  );
};
