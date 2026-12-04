'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import { AlertTriangle } from 'lucide-react';
import { nestApi } from '@/config/api.config';
import { useAuthStore } from '@/store/useAuthStore';
import usePlanStore from '@/store/usePlanStore';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import ModalOverlay from '@/components/common/ModalOverlay';
import Button from '@/components/common/Button';
import { clearAllChatSessions } from '@/components/plans/ai-chat/types';

// 소셜 전용 계정이 입력해야 하는 글자 — 서버 DELETE_CONFIRM_TEXT와 같다
const CONFIRM_TEXT = '탈퇴';
const HTTP_UNAUTHORIZED = 401;
const HTTP_TOO_MANY = 429;

// 지워지는 것 — 되돌릴 수 없다는 걸 누르기 전에 분명히 보여준다
const DELETED_ITEMS = ['저장한 일정과 챗봇 대화 기록', '커뮤니티 게시글·댓글·리뷰·좋아요', '채팅 메시지와 연결된 소셜 계정', '프로필 사진'];

// 마이페이지 맨 아래 회원 탈퇴 — 즉시 삭제. 비밀번호가 있는 계정은 비밀번호, 소셜 전용 계정은 '탈퇴' 입력으로 확인한다
export default function DeleteAccountSection() {
  const router = useRouter();
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const { show } = useSnackbar();
  const [open, setOpen] = useState(false);
  // undefined → 아직 모름(불러오는 중) / boolean → 비밀번호 있는 계정인지
  const [hasPassword, setHasPassword] = useState<boolean | undefined>(undefined);
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 탈퇴 직후 로그인 정보는 이 화면이 사라질 때 지운다 — 먼저 지우면 마이페이지의 '로그인 안 됨 → /login'
  // 이동이 홈 이동보다 앞서 로그인 화면에 떨어진다
  const deletedRef = useRef(false);
  useEffect(() => () => {
    if (deletedRef.current) clearAuth();
  }, [clearAuth]);

  const openModal = () => {
    setOpen(true);
    setValue('');
    setError(null);
    nestApi
      .get<{ hasPassword: boolean }>('/user/me')
      .then(({ data }) => setHasPassword(data.hasPassword))
      .catch(() => setError('회원 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'));
  };

  const close = () => {
    if (!submitting) setOpen(false);
  };

  const ready = hasPassword === undefined ? false : hasPassword ? value.length > 0 : value.trim() === CONFIRM_TEXT;

  const submit = async () => {
    if (!ready || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await nestApi.delete('/user/me', {
        data: hasPassword ? { password: value } : { confirmText: value.trim() },
      });
      // 이 기기에 남은 일정·대화도 비운다
      usePlanStore.getState().fullReset();
      clearAllChatSessions();
      deletedRef.current = true;
      show('탈퇴가 완료되었어요. 그동안 이용해 주셔서 고맙습니다.', 'success');
      router.replace('/');
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      setError(
        status === HTTP_UNAUTHORIZED ? '비밀번호가 맞지 않아요.'
          : status === HTTP_TOO_MANY ? '시도가 너무 많아요. 1분 뒤에 다시 시도해 주세요.'
            : '탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요.',
      );
      setSubmitting(false);
    }
  };

  return (
    <section className="pt-6 border-t border-gray-100 dark:border-white/8">
      <button
        type="button"
        onClick={openModal}
        className="min-h-11 text-sm text-gray-500 dark:text-white/55 hover:text-red-500 dark:hover:text-red-400 underline-offset-4 hover:underline transition-colors cursor-pointer"
      >
        회원 탈퇴
      </button>

      {open && (
        <ModalOverlay label="회원 탈퇴" onClose={close}>
          <div className="w-full max-w-md max-h-full overflow-y-auto bg-white dark:bg-[#2c2c2e] rounded-2xl shadow-2xl p-6 flex flex-col gap-5">
            <div className="flex items-start gap-3">
              <AlertTriangle size={20} className="text-red-500 flex-shrink-0 mt-0.5" aria-hidden />
              <div className="flex flex-col gap-1.5">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white/90">정말 탈퇴할까요?</h2>
                <p className="text-sm text-gray-600 dark:text-white/60 break-keep">
                  탈퇴하면 바로 아래 기록이 모두 지워지고, <strong className="font-semibold text-gray-900 dark:text-white/90">되돌릴 수 없어요.</strong>
                </p>
              </div>
            </div>
            <ul className="flex flex-col gap-1.5 rounded-xl bg-[#EFF6FF]/60 dark:bg-[#252527] px-4 py-3 text-sm text-gray-700 dark:text-white/75">
              {DELETED_ITEMS.map((item) => <li key={item}>· {item}</li>)}
            </ul>

            {hasPassword === undefined && !error && (
              <p className="text-sm text-gray-500 dark:text-white/55">확인 방법을 불러오는 중…</p>
            )}
            {hasPassword !== undefined && (
              <label className="flex flex-col gap-2">
                <span className="text-sm font-semibold text-gray-700 dark:text-white/75">
                  {hasPassword ? '본인 확인을 위해 비밀번호를 입력해 주세요' : `계속하려면 '${CONFIRM_TEXT}'라고 입력해 주세요`}
                </span>
                <input
                  type={hasPassword ? 'password' : 'text'}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && void submit()}
                  autoComplete={hasPassword ? 'current-password' : 'off'}
                  placeholder={hasPassword ? '비밀번호' : CONFIRM_TEXT}
                  className="px-4 py-3 rounded-xl border border-[#DBEAFE] dark:border-white/10 bg-white dark:bg-white/5 text-sm text-gray-900 dark:text-white outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </label>
            )}
            {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

            <div className="flex gap-2 justify-end">
              <Button variant="ghost" onClick={close} disabled={submitting}>취소</Button>
              <Button variant="danger" onClick={() => void submit()} disabled={!ready || submitting}>
                {submitting ? '탈퇴하는 중…' : '탈퇴하기'}
              </Button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </section>
  );
}
