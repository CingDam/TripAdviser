'use client';
import { useState } from 'react';
import ModalOverlay from '@/components/common/ModalOverlay';
import usePlanStore, { TripConfig } from '@/store/usePlanStore';
import Button from '@/components/common/Button';
import TripSetupForm from './TripSetupForm';

interface TripSetupModalProps {
  onClose: () => void;
}

// 일정 화면의 '공항·호텔 설정' — 고친 값은 [적용]에서만 일정에 반영한다
const TripSetupModal = ({ onClose }: TripSetupModalProps) => {
  const setTripConfig   = usePlanStore((s) => s.setTripConfig);
  const applyTripConfig = usePlanStore((s) => s.applyTripConfig);
  const tripConfig      = usePlanStore((s) => s.tripConfig);
  const isDayTrip       = usePlanStore((s) => s.dayPlans.length === 1);
  const [draft, setDraft] = useState<TripConfig>(tripConfig);

  const handleConfirm = () => {
    setTripConfig(draft);
    applyTripConfig();
    onClose();
  };

  // ModalOverlay(body 포탈 + fixed) — 패널 안 absolute면 모바일에서 잘렸다. 바깥 클릭으로는 닫지 않는다
  return (
    <ModalOverlay label="교통편과 숙소 정하기" onEscape={onClose}>
      <div className="bg-white dark:bg-[#2c2c2e] rounded-2xl shadow-2xl w-full max-w-[360px] max-h-full flex flex-col overflow-hidden">
        <div className="flex-shrink-0 px-5 py-4 border-b border-gray-100 dark:border-white/8">
          <h2 className="text-sm font-bold text-gray-900 dark:text-white/90">교통편 · 숙소 · 예산</h2>
          <p className="text-xs text-gray-500 dark:text-white/55 mt-1 leading-relaxed">
            공항·역과 숙소는 일정 앞뒤에 자동으로 들어가요.
          </p>
        </div>

        <div className="px-5 flex flex-col flex-1 min-h-0">
          <TripSetupForm draft={draft} setDraft={setDraft} isDayTrip={isDayTrip} />
        </div>

        <div className="flex-shrink-0 flex gap-2 px-5 py-4 border-t border-gray-100 dark:border-white/8">
          <Button variant="ghost" onClick={onClose} className="flex-1">
            취소
          </Button>
          <Button variant="primary" onClick={handleConfirm} className="flex-1">
            적용
          </Button>
        </div>
      </div>
    </ModalOverlay>
  );
};

export default TripSetupModal;
