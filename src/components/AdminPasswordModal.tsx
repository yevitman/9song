import React, { useState } from 'react';
import { Lock, X, Eye, EyeOff } from 'lucide-react';

interface AdminPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  title?: string;
  description?: string;
}

const ADMIN_PASS = '3247';
export const ADMIN_AUTH_KEY = 'admin_authenticated';
export const ADMIN_ALWAYS_PROMPT_KEY = 'admin_always_prompt_password';

export function clearAdminAuth(): void {
  try {
    sessionStorage.removeItem(ADMIN_AUTH_KEY);
    localStorage.removeItem(ADMIN_AUTH_KEY);
    window.dispatchEvent(new CustomEvent('admin-auth-change', { detail: false }));
  } catch {
    // ignore
  }
}

export function isAlwaysPromptPassword(): boolean {
  try {
    return localStorage.getItem(ADMIN_ALWAYS_PROMPT_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAlwaysPromptPassword(always: boolean): void {
  try {
    if (always) {
      localStorage.setItem(ADMIN_ALWAYS_PROMPT_KEY, 'true');
      localStorage.removeItem(ADMIN_AUTH_KEY);
    } else {
      localStorage.removeItem(ADMIN_ALWAYS_PROMPT_KEY);
    }
    window.dispatchEvent(new CustomEvent('admin-auth-change', { detail: isAdminAuthenticated() }));
  } catch {
    // ignore
  }
}

export function isAdminAuthenticated(): boolean {
  try {
    if (isAlwaysPromptPassword()) {
      return sessionStorage.getItem(ADMIN_AUTH_KEY) === 'true';
    }
    return (
      sessionStorage.getItem(ADMIN_AUTH_KEY) === 'true' ||
      localStorage.getItem(ADMIN_AUTH_KEY) === 'true'
    );
  } catch {
    return false;
  }
}

export const AdminPasswordModal: React.FC<AdminPasswordModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  title = '관리자 인증',
  description = '관리자 비밀번호를 입력해 주세요.',
}) => {
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [rememberAuth, setRememberAuth] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password === ADMIN_PASS) {
      setError(null);
      setPassword('');
      try {
        sessionStorage.setItem(ADMIN_AUTH_KEY, 'true');
        if (rememberAuth && !isAlwaysPromptPassword()) {
          localStorage.setItem(ADMIN_AUTH_KEY, 'true');
        } else {
          localStorage.removeItem(ADMIN_AUTH_KEY);
        }
        window.dispatchEvent(new CustomEvent('admin-auth-change', { detail: true }));
      } catch {
        // ignore
      }
      onSuccess();
    } else {
      setError('비밀번호가 올바르지 않습니다.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm sm:max-w-md overflow-hidden border border-stone-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100">
          <div className="flex items-center space-x-2 text-stone-800 min-w-0">
            <Lock className="w-4 h-4 text-amber-800 shrink-0" />
            <span className="font-bold text-sm truncate whitespace-nowrap">{title}</span>
          </div>
          <button
            id="btn-close-admin-modal"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 p-1 rounded-lg shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-stone-500 leading-relaxed">{description}</p>

          <div>
            <div className="relative pt-0.5">
              <input
                id="input-admin-password"
                type={showPass ? 'text' : 'password'}
                autoFocus
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                placeholder="비밀번호 4자리"
                className="w-full px-3.5 h-11 bg-stone-50 border border-stone-200 rounded-xl text-sm leading-normal tracking-widest text-center font-mono focus:outline-none focus:ring-2 focus:ring-amber-800 focus:bg-white transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-stone-400 hover:text-stone-600 cursor-pointer"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {error && <p className="text-xs text-rose-600 mt-1.5 font-medium text-center">{error}</p>}
          </div>

          <div className="flex items-center justify-between text-xs text-stone-600 pt-0.5">
            <label className="flex items-center space-x-2 cursor-pointer select-none">
              <input
                type="checkbox"
                id="chk-remember-admin"
                checked={rememberAuth}
                onChange={(e) => setRememberAuth(e.target.checked)}
                className="rounded border-stone-300 text-amber-800 focus:ring-amber-800 cursor-pointer"
              />
              <span className="text-[11px] sm:text-xs">이 기기에서 로그인 상태 유지</span>
            </label>
          </div>

          <div className="flex space-x-2 pt-1">
            <button
              type="button"
              id="btn-cancel-admin"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-xl border border-stone-200 text-stone-600 text-xs font-medium hover:bg-stone-50 active:scale-98 transition-all cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              id="btn-submit-admin"
              className="flex-1 py-2.5 px-4 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold active:scale-98 transition-all shadow-xs cursor-pointer"
            >
              확인
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
