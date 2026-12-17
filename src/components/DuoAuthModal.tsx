import React, { useState } from 'react';
import { Lock, Mail, User, X } from 'lucide-react';
import { loginOrRegister, UserProfile } from '../services/api';
import { playTap, playWin } from '../utils/soundFx';
import { FrogSticker } from './FrogSticker';

interface DuoAuthModalProps {
  isSimulator?: boolean;
  onClose: () => void;
  onSuccess: (user: UserProfile) => void;
}

export const DuoAuthModal: React.FC<DuoAuthModalProps> = ({
  isSimulator = false,
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError('กรุณากรอกอีเมลและรหัสผ่าน');
      return;
    }
    if (mode === 'register' && !name.trim()) {
      setError('กรุณากรอกชื่อเล่นของคุณ');
      return;
    }

    setLoading(true);
    try {
      const user = await loginOrRegister({ mode, email, password, name });
      playWin();
      onSuccess(user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`${
        isSimulator ? 'absolute' : 'fixed'
      } inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4`}
      onClick={onClose}
    >
      <div
        className={`flex w-full flex-col overflow-hidden rounded-t-[32px] bg-[#FFFDF8] shadow-2xl ${
          isSimulator ? 'max-h-[90%]' : 'max-h-[90dvh] max-w-md sm:rounded-[32px]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <div className="flex rounded-2xl bg-[#EFF5E6] p-1 text-xs font-black">
            <button
              type="button"
              onClick={() => {
                playTap();
                setMode('login');
                setError(null);
              }}
              className={`rounded-xl px-3.5 py-1.5 transition ${
                mode === 'login' ? 'bg-[#95C459] text-white' : 'text-[#5A684C]'
              }`}
            >
              เข้าสู่ระบบ
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                setMode('register');
                setError(null);
              }}
              className={`rounded-xl px-3.5 py-1.5 transition ${
                mode === 'register' ? 'bg-[#95C459] text-white' : 'text-[#5A684C]'
              }`}
            >
              สมัครสมาชิก
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#F2F6EC] text-[#5B674E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="space-y-3.5 overflow-y-auto px-5 pt-2 pb-6">
          <div className="flex flex-col items-center text-center">
            <FrogSticker
              name={mode === 'login' ? 'hero' : 'heart-beam'}
              size={76}
              className="animate-frog-bounce"
            />
            <h2 className="mt-2 text-lg font-black text-[#2C3424]">
              {mode === 'login' ? 'ยินดีต้อนรับกลับ!' : 'สร้างบัญชี KeroSign'}
            </h2>
          </div>

          {mode === 'register' && (
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7B8B6C]" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ชื่อเล่นของคุณ"
                className="w-full rounded-2xl border-2 border-[#E2ECD5] bg-white py-3 pr-4 pl-10 text-sm font-bold text-[#2C3424] outline-none focus:border-[#95C459]"
              />
            </div>
          )}

          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7B8B6C]" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="อีเมล"
              className="w-full rounded-2xl border-2 border-[#E2ECD5] bg-white py-3 pr-4 pl-10 text-sm font-bold text-[#2C3424] outline-none focus:border-[#95C459]"
            />
          </div>

          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7B8B6C]" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="รหัสผ่าน"
              className="w-full rounded-2xl border-2 border-[#E2ECD5] bg-white py-3 pr-4 pl-10 text-sm font-bold text-[#2C3424] outline-none focus:border-[#95C459]"
            />
          </div>

          {error && (
            <div className="rounded-2xl bg-[#FCE8E7] px-3.5 py-2 text-center text-xs font-black text-[#9E3B44]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="duo-btn-green w-full rounded-2xl py-3.5 text-sm font-black disabled:opacity-50"
          >
            {loading
              ? 'กำลังดำเนินการ...'
              : mode === 'login'
                ? 'เข้าสู่ระบบ'
                : 'สมัครสมาชิก'}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-1.5 text-center text-xs font-extrabold text-[#7A886B] hover:text-[#4F5D42]"
          >
            ใช้งานแบบไม่ล็อกอินไปก่อน
          </button>
        </form>
      </div>
    </div>
  );
};
