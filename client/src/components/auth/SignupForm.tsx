'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import { Globe, Check, X, Eye, EyeOff, Mail, ShieldCheck, Shuffle } from 'lucide-react';
import axios from 'axios';
import { nestApi } from '@/config/api.config';
import { useAuthStore } from '@/store/useAuthStore';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import Button from '@/components/common/Button';
import { generateNickname } from '@/utils/nickname';
import SocialLoginButtons from './SocialLoginButtons';

const VERIFY_TIMEOUT_SEC = 180;

const INPUT_CLASS =
  'w-full px-4 py-3 rounded-xl border border-[#DBEAFE] dark:border-white/10 ' +
  'bg-[#EFF6FF]/50 dark:bg-white/5 text-[#0f172a] dark:text-white/90 ' +
  'placeholder-[#0f172a]/30 dark:placeholder-white/25 text-sm outline-none ' +
  'focus:border-[#2563EB] dark:focus:border-[#60A5FA] focus:bg-white ' +
  'dark:focus:bg-white/8 transition-all';

// 서버 DTO @Matches와 동일한 기준 — 소문자·숫자·ASCII 특수문자 각 1자 이상 + 허용 문자셋만
// [!-/:-@[-`{-~]는 영숫자를 뺀 ASCII 특수문자, [!-~]는 ASCII 출력 문자 전체(공백·한글·이모지 제외)
const PW_REQUIREMENTS = [
  { label: '8자 이상',           test: (pw: string) => pw.length >= 8 },
  { label: '영문 소문자',         test: (pw: string) => /[a-z]/.test(pw) },
  { label: '숫자',               test: (pw: string) => /\d/.test(pw) },
  { label: '특수문자',           test: (pw: string) => /[!-/:-@[-`{-~]/.test(pw) },
  { label: '공백·한글 등 사용 불가', test: (pw: string) => pw.length > 0 && /^[!-~]+$/.test(pw) },
];

type VerifyStep = 'idle' | 'sent' | 'verified';

export default function SignupForm() {
  const router = useRouter();
  const { setAuth } = useAuthStore();
  const { show } = useSnackbar();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [verifyStep, setVerifyStep] = useState<VerifyStep>('idle');
  const [pw, setPw] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showPwConfirm, setShowPwConfirm] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setTimeLeft(VERIFY_TIMEOUT_SEC);
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, []);

  const formatTime = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const pwMet = PW_REQUIREMENTS.map((r) => r.test(pw));
  const allPwMet = pwMet.every(Boolean);
  const pwMatch = pwConfirm.length > 0 && pw === pwConfirm;
  const pwMismatch = pwConfirm.length > 0 && pw !== pwConfirm;

  const canSubmit = !loading && !!name && verifyStep === 'verified' && allPwMet && pwMatch;

  // 1단계: 인증코드 발송
  const handleSendCode = async () => {
    setSendingCode(true);
    try {
      await nestApi.post('/auth/send-verification', { email });
      setVerifyStep('sent');
      setCode('');
      startTimer();
      show('인증코드를 발송했습니다. 메일함을 확인해 주세요', 'info');
    } catch (error: unknown) {
      const message = axios.isAxiosError(error)
        ? ((error.response?.data as { message?: string })?.message ?? '발송에 실패했습니다')
        : '발송에 실패했습니다';
      show(message, 'error');
    } finally {
      setSendingCode(false);
    }
  };

  // 2단계: 코드 확인
  const handleVerifyCode = async () => {
    setVerifyingCode(true);
    try {
      await nestApi.post('/auth/verify-code', { email, code });
      setVerifyStep('verified');
      if (timerRef.current) clearInterval(timerRef.current);
      setTimeLeft(0);
      show('이메일이 인증되었습니다', 'success');
    } catch (error: unknown) {
      const message = axios.isAxiosError(error)
        ? ((error.response?.data as { message?: string })?.message ?? '인증에 실패했습니다')
        : '인증에 실패했습니다';
      show(message, 'error');
    } finally {
      setVerifyingCode(false);
    }
  };

  // 3단계: 회원가입
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allPwMet) { show('비밀번호 조건을 모두 충족해야 합니다', 'warning'); return; }
    if (pw !== pwConfirm) { show('비밀번호가 일치하지 않습니다', 'warning'); return; }

    setLoading(true);
    try {
      const res = await nestApi.post<{ accessToken: string }>('/auth/register', { name, email, pw });
      setAuth(res.data.accessToken);
      show('환영합니다! 가입이 완료되었습니다', 'success');
      router.push('/');
    } catch (error: unknown) {
      const message = axios.isAxiosError(error)
        ? ((error.response?.data as { message?: string })?.message ?? '회원가입에 실패했습니다')
        : '회원가입에 실패했습니다';
      show(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-180px)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="bg-white dark:bg-[#2c2c2e] border border-[#DBEAFE]/60 dark:border-white/8 rounded-3xl p-8 shadow-xl shadow-[#DBEAFE]/40 dark:shadow-black/40">
          {/* 로고 */}
          <div className="flex flex-col items-center gap-3 mb-8">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#0EA5E9] flex items-center justify-center shadow-lg shadow-[#2563EB]/30">
              <Globe size={22} className="text-white" strokeWidth={2.5} />
            </div>
            <div className="text-center">
              <h1 className="text-xl font-black tracking-tight text-[#0f172a] dark:text-white">
                Plan<span className="bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] bg-clip-text text-transparent">it</span>
              </h1>
              <p className="text-sm text-[#0f172a]/65 dark:text-white/55 mt-0.5">AI와 함께하는 스마트한 여행 계획</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {/* 이름 */}
            <div>
              <label className="block text-xs font-semibold text-[#0f172a]/65 dark:text-white/55 mb-1.5">닉네임</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="닉네임을 입력하세요"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={INPUT_CLASS}
                  required
                  maxLength={15}
                  autoComplete="name"
                />
                <button
                  type="button"
                  onClick={() => setName(generateNickname())}
                  className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[#DBEAFE] dark:border-white/10 text-[#0f172a]/60 dark:text-white/50 hover:border-[#2563EB] dark:hover:border-[#60A5FA] hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-all cursor-pointer whitespace-nowrap"
                  title="닉네임 자동 생성"
                >
                  <Shuffle size={13} />
                  자동 생성
                </button>
              </div>
            </div>

            {/* 이메일 + 인증코드 발송 */}
            <div>
              <label className="block text-xs font-semibold text-[#0f172a]/65 dark:text-white/55 mb-1.5">이메일</label>
              <div className="flex gap-2">
                <input
                  type="email"
                  placeholder="이메일을 입력하세요"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setVerifyStep('idle'); }}
                  className={`${INPUT_CLASS} ${verifyStep === 'verified' ? 'border-emerald-400 dark:border-emerald-500' : ''}`}
                  required
                  disabled={verifyStep === 'verified'}
                  autoComplete="email"
                />
                <button
                  type="button"
                  onClick={handleSendCode}
                  disabled={!email || sendingCode || verifyStep === 'verified'}
                  className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[#DBEAFE] dark:border-white/10 text-[#0f172a]/60 dark:text-white/50 hover:border-[#2563EB] dark:hover:border-[#60A5FA] hover:text-[#2563EB] dark:hover:text-[#60A5FA] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer whitespace-nowrap"
                >
                  <Mail size={13} />
                  {sendingCode ? '발송 중' : verifyStep === 'sent' ? '재발송' : '인증코드 발송'}
                </button>
              </div>

              {/* 인증코드 입력 — 코드 발송 후 표시 */}
              {verifyStep === 'sent' && (
                <div className="flex gap-2 mt-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      placeholder="인증코드 6자리"
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className={`${INPUT_CLASS} pr-16 ${timeLeft === 0 ? 'border-red-400 dark:border-red-500' : ''}`}
                      maxLength={6}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                    />
                    <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold tabular-nums pointer-events-none ${timeLeft === 0 ? 'text-red-500 dark:text-red-400' : 'text-[#2563EB] dark:text-[#60A5FA]'}`}>
                      {timeLeft === 0 ? '만료' : formatTime(timeLeft)}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={handleVerifyCode}
                    disabled={code.length !== 6 || verifyingCode}
                    className="shrink-0 text-xs"
                  >
                    {verifyingCode ? '확인 중' : '확인'}
                  </Button>
                </div>
              )}

              {/* 인증 완료 배지 */}
              {verifyStep === 'verified' && (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-emerald-500 dark:text-emerald-400">
                  <ShieldCheck size={13} strokeWidth={2.5} />
                  이메일 인증 완료
                </p>
              )}
            </div>

            {/* 비밀번호 — 이메일 인증 후에만 활성화 */}
            <div>
              <label className="block text-xs font-semibold text-[#0f172a]/65 dark:text-white/55 mb-1.5">비밀번호</label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  placeholder="비밀번호를 입력하세요"
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  className={`${INPUT_CLASS} pr-11`}
                  required
                  disabled={verifyStep !== 'verified'}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  disabled={verifyStep !== 'verified'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-[#0f172a]/65 dark:text-white/55 hover:text-[#0f172a]/70 dark:hover:text-white/60 disabled:opacity-30 transition-colors cursor-pointer"
                  aria-label={showPw ? '비밀번호 숨기기' : '비밀번호 보기'}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {pw.length > 0 && (
                <ul className="mt-2 flex flex-col gap-1">
                  {PW_REQUIREMENTS.map((req, i) => (
                    <li
                      key={req.label}
                      className={`flex items-center gap-1.5 text-xs transition-colors ${pwMet[i] ? 'text-emerald-500 dark:text-emerald-400' : 'text-[#0f172a]/65 dark:text-white/55'}`}
                    >
                      {pwMet[i] ? <Check size={12} strokeWidth={3} /> : <X size={12} strokeWidth={3} />}
                      {req.label}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* 비밀번호 확인 */}
            <div>
              <label className="block text-xs font-semibold text-[#0f172a]/65 dark:text-white/55 mb-1.5">비밀번호 확인</label>
              <div className="relative">
                <input
                  type={showPwConfirm ? 'text' : 'password'}
                  placeholder="비밀번호를 다시 입력하세요"
                  value={pwConfirm}
                  onChange={(e) => setPwConfirm(e.target.value)}
                  className={`${INPUT_CLASS} pr-11 ${
                    pwConfirm.length > 0
                      ? pwMatch ? 'border-emerald-400 dark:border-emerald-500' : 'border-red-400 dark:border-red-500'
                      : ''
                  }`}
                  required
                  disabled={verifyStep !== 'verified'}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPwConfirm(!showPwConfirm)}
                  disabled={verifyStep !== 'verified'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-[#0f172a]/65 dark:text-white/55 hover:text-[#0f172a]/70 dark:hover:text-white/60 disabled:opacity-30 transition-colors cursor-pointer"
                  aria-label={showPwConfirm ? '비밀번호 숨기기' : '비밀번호 보기'}
                >
                  {showPwConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {pwMismatch && (
                <p className="mt-1.5 text-xs text-red-500 dark:text-red-400">비밀번호가 일치하지 않습니다</p>
              )}
              {pwMatch && (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-emerald-500 dark:text-emerald-400">
                  <Check size={12} strokeWidth={3} /> 비밀번호가 일치합니다
                </p>
              )}
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={!canSubmit}
              className="w-full mt-2 bg-[#2563EB] text-white hover:bg-[#1D4ED8] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] shadow-md shadow-[#2563EB]/25 dark:shadow-[#3B82F6]/20"
            >
              {loading ? '가입 중...' : '회원가입'}
            </Button>
            <p className="text-center text-xs text-[#0f172a]/65 dark:text-white/55">
              가입하면 <Link href="/terms" className="underline hover:text-[#2563EB]">이용약관</Link>과{' '}
              <Link href="/privacy" className="underline hover:text-[#2563EB]">개인정보 처리방침</Link>에 동의하게 됩니다.
            </p>
          </form>

          <div className="flex items-center gap-3 my-5">
            <div className="flex-1 h-px bg-[#DBEAFE]/60 dark:bg-white/8" />
            <span className="text-xs text-[#0f172a]/65 dark:text-white/55 shrink-0">또는 소셜 계정으로 시작</span>
            <div className="flex-1 h-px bg-[#DBEAFE]/60 dark:bg-white/8" />
          </div>

          <SocialLoginButtons />

          <p className="text-center text-sm text-[#0f172a]/65 dark:text-white/55 mt-6">
            이미 계정이 있으신가요?{' '}
            <Link href="/login" className="font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline">
              로그인
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
