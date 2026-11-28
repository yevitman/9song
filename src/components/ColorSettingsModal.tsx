import React, { useState } from 'react';
import { Palette, X, Check, Sparkles } from 'lucide-react';
import { SOLID_COLOR_THEMES, SolidColorTheme } from '../themeConfig';

interface ColorSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentThemeId: string;
  onSelectTheme: (themeId: string) => void;
}

export const ColorSettingsModal: React.FC<ColorSettingsModalProps> = ({
  isOpen,
  onClose,
  currentThemeId,
  onSelectTheme,
}) => {
  const [selectedId, setSelectedId] = useState(currentThemeId);
  const [activeCategory, setActiveCategory] = useState<string>('전체');

  if (!isOpen) return null;

  const categories = ['전체', '따뜻한 톤', '차분한 톤', '파스텔 톤', '심플 톤'];

  const filteredThemes =
    activeCategory === '전체'
      ? SOLID_COLOR_THEMES
      : SOLID_COLOR_THEMES.filter((t) => t.category === activeCategory);

  const handleApply = () => {
    onSelectTheme(selectedId);
    onClose();
  };

  const currentTheme = SOLID_COLOR_THEMES.find((t) => t.id === selectedId) || SOLID_COLOR_THEMES[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-stone-200 flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100 bg-stone-50/70">
          <div className="flex items-center space-x-2.5 text-stone-900">
            <div className="w-8 h-8 rounded-xl bg-amber-800 text-white flex items-center justify-center shadow-xs">
              <Palette className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm text-stone-900 whitespace-nowrap truncate">배경 단색 컬러 설정 (관리자)</div>
              <div className="text-[11px] text-stone-500 whitespace-nowrap truncate">원하시는 단색 배경을 선택해 주세요</div>
            </div>
          </div>
          <button
            id="btn-close-color-settings"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 p-1.5 rounded-lg hover:bg-stone-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center space-x-1 px-4 py-2 bg-stone-100/70 border-b border-stone-200/70 overflow-x-auto scrollbar-none">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                activeCategory === cat
                  ? 'bg-amber-800 text-white shadow-xs'
                  : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Color Palette Grid */}
        <div className="p-4 overflow-y-auto flex-1 space-y-3">
          {/* Live Preview Box */}
          <div className="p-3 rounded-xl border border-stone-200/80 bg-stone-50 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div
                className="w-9 h-9 rounded-xl border border-stone-300 shadow-xs flex items-center justify-center transition-colors"
                style={{ backgroundColor: currentTheme.colorCode }}
              >
                <Sparkles className="w-4 h-4 text-stone-700/60" />
              </div>
              <div>
                <div className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
                  <span>선택된 색상: {currentTheme.name}</span>
                  <span className="text-[10px] font-normal text-stone-400 font-mono">
                    {currentTheme.colorCode}
                  </span>
                </div>
                <div className="text-[11px] text-stone-500">분류: {currentTheme.category}</div>
              </div>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
              단색
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-2 gap-2">
            {filteredThemes.map((theme: SolidColorTheme) => {
              const isSelected = theme.id === selectedId;
              return (
                <button
                  key={theme.id}
                  id={`color-choice-${theme.id}`}
                  onClick={() => setSelectedId(theme.id)}
                  className={`flex items-center p-2.5 rounded-xl border transition-all text-left group ${
                    isSelected
                      ? 'border-amber-700 bg-amber-50/50 shadow-xs ring-2 ring-amber-600/30'
                      : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50/80'
                  }`}
                >
                  <div
                    className="w-7 h-7 rounded-lg border border-stone-300/80 shadow-2xs mr-2.5 shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: theme.colorCode }}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 text-amber-900" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-stone-900 truncate">
                      {theme.name}
                    </div>
                    <div className="text-[10px] font-mono text-stone-400">
                      {theme.colorCode}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-end space-x-2 px-5 py-3.5 border-t border-stone-100 bg-stone-50">
          <button
            type="button"
            id="btn-cancel-color-settings"
            onClick={onClose}
            className="py-2 px-4 rounded-xl border border-stone-200 text-stone-600 text-xs font-medium hover:bg-white active:scale-98 transition-all"
          >
            취소
          </button>
          <button
            type="button"
            id="btn-apply-color-settings"
            onClick={handleApply}
            className="py-2 px-5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold active:scale-98 transition-all shadow-xs flex items-center space-x-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            <span>배경색 적용하기</span>
          </button>
        </div>
      </div>
    </div>
  );
};
