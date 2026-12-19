import React, { useRef, useState } from 'react';
import { Lock, Mail, User } from 'lucide-react';
import {
  isBackendAuthConfigured,
  loginOrRegister,
  UserProfile,
} from '../services/api';
import { UiLanguage } from '../types/sign';
import { playTap, playWin } from '../utils/soundFx';
import { ActionButton } from './ActionButton';
import { BottomSheet } from './BottomSheet';
import { FrogSticker, FrogStickerName } from './FrogSticker';

interface DuoAuthModalProps {
  open: boolean;
  uiLanguage: UiLanguage;
  currentUser: UserProfile;
  reducedMotion: boolean;
  onClose: () => void;
  onSuccess: (user: UserProfile) => void;
}

export const DuoAuthModal: React.FC<DuoAuthModalProps> = ({
  open,
  uiLanguage,
  currentUser,
  reducedMotion,
  onClose,
  onSuccess,
}) => {
  const isEn = uiLanguage === 'en';
  const authConfigured = isBackendAuthConfigured();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState(currentUser.name);
  const [avatar, setAvatar] = useState<FrogStickerName>(currentUser.avatar);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameRef = useRef<HTMLInputElement | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  const handleLocalSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = name.trim();
    if (!trimmed) {
      setError(isEn ? 'Please enter a display name.' : 'กรุณากรอกชื่อเล่นก่อนบันทึก');
      nameRef.current?.focus();
      return;
    }
    const nextUser: UserProfile = {
      id: currentUser.id || 'guest',
      name: trimmed,
      email: currentUser.isGuest ? '' : currentUser.email,
      avatar,
      isGuest: currentUser.isGuest,
    };
    playWin();
    onSuccess(nextUser);
    onClose();
  };

  const handleSubmitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mode === 'register' && !name.trim()) {
      setError(isEn ? 'Please enter a nickname.' : 'กรุณากรอกชื่อเล่นของคุณ');
      nameRef.current?.focus();
      return;
    }
    if (!email.trim()) {
      setError(isEn ? 'Please enter your email.' : 'กรุณากรอกอีเมล');
      emailRef.current?.focus();
      return;
    }
    if (!password.trim()) {
      setError(isEn ? 'Please enter your password.' : 'กรุณากรอกรหัสผ่าน');
      passwordRef.current?.focus();
      return;
    }

    setLoading(true);
    try {
      const user = await loginOrRegister({ mode, email, password, name });
      playWin();
      onSuccess(user);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Sign-in failed. Please try again.'
            : 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={
        authConfigured
          ? mode === 'login'
            ? isEn
              ? 'Sign in to KeroSign'
              : 'เข้าสู่ระบบ KeroSign'
            : isEn
              ? 'Create account'
              : 'สมัครสมาชิก KeroSign'
          : isEn
            ? 'Local device profile'
            : 'โปรไฟล์บนเครื่องนี้'
      }
      closeLabel={isEn ? 'Close' : 'ปิด'}
      maxWidthClass="md600:max-w-md"
    >
      {!authConfigured ? (
        <form onSubmit={handleLocalSave} className="space-y-4">
          <div className="flex items-center gap-3 rounded-panel border border-ks-border bg-ks-primary-soft p-3.5">
            <FrogSticker
              name={avatar}
              size={52}
              reducedMotion={reducedMotion}
              decorative
            />
            <p className="text-xs font-semibold text-ks-ink">
              {isEn
                ? 'Cloud sync is not configured in this build. Your progress and nickname are saved locally on this browser without email or password.'
                : 'เวอร์ชันนี้ยังไม่ได้เชื่อมต่อระบบบัญชีออนไลน์ ข้อมูลการเรียนและชื่อของคุณจะถูกบันทึกไว้บนเบราว์เซอร์นี้โดยไม่ต้องใช้อีเมลหรือรหัสผ่าน'}
            </p>
          </div>

          <div>
            <label htmlFor="ks-local-nickname" className="mb-1 block text-sm font-bold text-ks-ink">
              {isEn ? 'Nickname' : 'ชื่อเล่นของคุณ'}
            </label>
            <input
              ref={nameRef}
              id="ks-local-nickname"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder={isEn ? 'e.g. Mint…' : 'เช่น มินท์ หรือ น้องกบ…'}
              className="ks-focus-ring min-h-[48px] w-full rounded-control border-2 border-ks-border-control bg-white px-3.5 py-2 text-base font-medium text-ks-ink"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            {(['peace', 'hero', 'ily', 'dj'] as FrogStickerName[]).map((av) => {
              const active = avatar === av;
              return (
                <button
                  key={av}
                  type="button"
                  aria-pressed={active}
                  aria-label={av}
                  onClick={() => {
                    playTap();
                    setAvatar(av);
                  }}
                  className={`ks-focus-ring flex h-14 items-center justify-center rounded-control border-2 ${
                    active
                      ? 'border-ks-primary-depth bg-ks-primary-soft'
                      : 'border-ks-border bg-white'
                  }`}
                >
                  <FrogSticker name={av} size={36} preferStatic decorative />
                </button>
              );
            })}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-control border border-ks-correction-depth bg-ks-correction-soft px-3 py-2 text-sm font-bold text-ks-correction-ink"
            >
              {error}
            </div>
          )}

          <div className="space-y-2 pt-1">
            <ActionButton type="submit" variant="primary" fullWidth>
              {isEn ? 'Save local profile' : 'บันทึกโปรไฟล์บนเครื่อง'}
            </ActionButton>
            <ActionButton variant="secondary" fullWidth onClick={onClose}>
              {isEn ? 'Continue as guest' : 'ใช้งานแบบผู้เยี่ยมชมต่อ'}
            </ActionButton>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSubmitAuth} className="space-y-4">
          <div role="tablist" className="grid grid-cols-2 gap-1.5 rounded-control border border-ks-border bg-ks-surface-subtle p-1">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                playTap();
                setMode('login');
                setError(null);
              }}
              className={`ks-focus-ring min-h-[40px] rounded-[8px] text-sm font-bold ${
                mode === 'login' ? 'bg-ks-primary text-ks-primary-ink' : 'text-ks-ink-secondary'
              }`}
            >
              {isEn ? 'Sign in' : 'เข้าสู่ระบบ'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => {
                playTap();
                setMode('register');
                setError(null);
              }}
              className={`ks-focus-ring min-h-[40px] rounded-[8px] text-sm font-bold ${
                mode === 'register' ? 'bg-ks-primary text-ks-primary-ink' : 'text-ks-ink-secondary'
              }`}
            >
              {isEn ? 'Register' : 'สมัครสมาชิก'}
            </button>
          </div>

          {mode === 'register' && (
            <div>
              <label htmlFor="ks-auth-name" className="mb-1 block text-sm font-bold text-ks-ink">
                {isEn ? 'Nickname' : 'ชื่อเล่น'}
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ks-ink-secondary" aria-hidden="true" />
                <input
                  ref={nameRef}
                  id="ks-auth-name"
                  type="text"
                  autoComplete="nickname"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="ks-focus-ring min-h-[48px] w-full rounded-control border-2 border-ks-border bg-white py-2 pr-3 pl-10 text-base text-ks-ink"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="ks-auth-email" className="mb-1 block text-sm font-bold text-ks-ink">
              {isEn ? 'Email' : 'อีเมล'}
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ks-ink-secondary" aria-hidden="true" />
              <input
                ref={emailRef}
                id="ks-auth-email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="ks-focus-ring min-h-[48px] w-full rounded-control border-2 border-ks-border bg-white py-2 pr-3 pl-10 text-base text-ks-ink"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ks-auth-password" className="mb-1 block text-sm font-bold text-ks-ink">
              {isEn ? 'Password' : 'รหัสผ่าน'}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ks-ink-secondary" aria-hidden="true" />
              <input
                ref={passwordRef}
                id="ks-auth-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="ks-focus-ring min-h-[48px] w-full rounded-control border-2 border-ks-border bg-white py-2 pr-3 pl-10 text-base text-ks-ink"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-control border border-ks-correction-depth bg-ks-correction-soft px-3 py-2 text-sm font-bold text-ks-correction-ink"
            >
              {error}
            </div>
          )}

          <ActionButton type="submit" variant="primary" fullWidth busy={loading}>
            {mode === 'login'
              ? isEn
                ? 'Sign in'
                : 'เข้าสู่ระบบ'
              : isEn
                ? 'Create account'
                : 'สมัครสมาชิก'}
          </ActionButton>

          <ActionButton variant="secondary" fullWidth onClick={onClose}>
            {isEn ? 'Continue without signing in' : 'ใช้งานแบบไม่ล็อกอิน'}
          </ActionButton>
        </form>
      )}
    </BottomSheet>
  );
};
