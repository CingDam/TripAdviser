"use client"
import usePlanStore, { GooglePlace } from '@/store/usePlanStore'
import ModalOverlay from '@/components/common/ModalOverlay'
import Button from '@/components/common/Button'

interface ClearConfirmModalProps {
  isAllView: boolean;
  currentPlaces: GooglePlace[];
  onClose: () => void;
}

// 초기화 확인 — 전체보기면 모든 날, 아니면 선택한 날의 일반 장소만 지운다
const ClearConfirmModal = ({ isAllView, currentPlaces, onClose }: ClearConfirmModalProps) => {
  const selectedDate   = usePlanStore((s) => s.selectedDate);
  const clearDayPlans  = usePlanStore((s) => s.clearDayPlans);
  const reorderDayPlan = usePlanStore((s) => s.reorderDayPlan);

  return (
    <ModalOverlay
      label={isAllView ? '전체 일정 초기화 확인' : '이 날의 장소 삭제 확인'}
      onEscape={onClose}
    >
      <div className="bg-white dark:bg-[#2c2c2e] rounded-2xl shadow-2xl w-full max-w-[300px] p-5 flex flex-col gap-4">
        <div>
          <p className="text-sm font-bold text-gray-900 dark:text-white/90">
            {isAllView ? '전체 일정을 초기화할까요?' : '이 날의 장소를 모두 삭제할까요?'}
          </p>
          <p className="text-xs text-gray-500 dark:text-white/55 mt-1">
            {isAllView ? '모든 날짜의 장소가 삭제됩니다.' : '삭제 후 되돌릴 수 없습니다.'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose} className="flex-1">
            취소
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (isAllView) {
                clearDayPlans();
              } else {
                // 슬롯은 유지하고 일반 장소만 삭제
                reorderDayPlan(selectedDate, currentPlaces.filter((p) => p.slotType));
              }
              onClose();
            }}
            className="flex-1"
          >
            삭제
          </Button>
        </div>
      </div>
    </ModalOverlay>
  );
};

export default ClearConfirmModal;
