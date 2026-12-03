"use client"
import { Sparkles } from 'lucide-react'
import usePlanStore from '@/store/usePlanStore'
import ModalOverlay from '@/components/common/ModalOverlay'
import Button from '@/components/common/Button'

interface CityInputModalProps {
  onClose: () => void;
  onGenerate: () => void;
}

// AI로 채우기 전 날짜별 여행 도시 입력 — 비운 날은 AI가 배분한다
const CityInputModal = ({ onClose, onGenerate }: CityInputModalProps) => {
  const dayPlans     = usePlanStore((s) => s.dayPlans);
  const searchParams = usePlanStore((s) => s.searchParams);
  const dayCities    = usePlanStore((s) => s.dayCities);
  const setDayCities = usePlanStore((s) => s.setDayCities);

  return (
    <ModalOverlay label="날짜별 여행 도시" onEscape={onClose}>
      <div className="bg-white dark:bg-[#2c2c2e] rounded-3xl shadow-2xl w-full max-w-[300px] max-h-[min(480px,100%)] flex flex-col overflow-hidden border border-[#DBEAFE]/60 dark:border-white/8">
        {/* 헤더 */}
        <div className="px-5 pt-5 pb-3">
          <p className="text-sm font-bold text-[#0f172a] dark:text-white">날짜별 여행 도시</p>
          <p className="text-xs text-[#0f172a]/65 dark:text-white/55 mt-0.5">비워두면 AI가 자동으로 도시를 배분해요</p>
        </div>

        {/* 날짜 목록 */}
        <div className="flex-1 overflow-y-auto px-5 space-y-2 pb-3">
          {dayPlans.map((dp, i) => (
            <div key={dp.date} className="flex items-center gap-2">
              <span className="text-xs text-[#0f172a]/65 dark:text-white/55 w-12 flex-shrink-0">Day {i + 1}</span>
              <input
                type="text"
                value={dayCities[dp.date] ?? ''}
                onChange={(e) => setDayCities({ ...dayCities, [dp.date]: e.target.value })}
                placeholder={searchParams || '도시명'}
                className="flex-1 text-xs px-3 py-2 rounded-xl border border-[#DBEAFE] dark:border-white/10 bg-[#F8FAFF] dark:bg-[#252527] text-[#0f172a] dark:text-white/80 placeholder:text-gray-500 dark:placeholder:text-white/55 outline-none focus:border-[#2563EB]/50 dark:focus:border-[#3B82F6]/50 transition-colors"
              />
            </div>
          ))}
        </div>

        {/* 버튼 */}
        <div className="px-5 pb-5 pt-2 flex gap-2">
          <Button variant="ghost" onClick={onClose} className="flex-1">취소</Button>
          <Button
            variant="primary"
            className="flex-1"
            onClick={onGenerate}
          >
            <Sparkles size={13} className="mr-1" />
            생성하기
          </Button>
        </div>
      </div>
    </ModalOverlay>
  );
};

export default CityInputModal;
