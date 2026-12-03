"use client"
import ModalOverlay from '@/components/common/ModalOverlay'
import Button from '@/components/common/Button'

interface SavedChoiceModalProps {
  onStay: () => void;
  onLeave: () => void;
}

// 저장 직후 — 이어서 편집할지, 마이페이지로 갈지 고른다. 저장은 이미 끝났으므로 Esc는 '계속 편집'과 같다
const SavedChoiceModal = ({ onStay, onLeave }: SavedChoiceModalProps) => (
  <ModalOverlay label="저장 후 이동 선택" onEscape={onStay}>
    <div className="bg-white dark:bg-[#2c2c2e] rounded-2xl shadow-2xl w-full max-w-[320px] p-5 flex flex-col gap-4">
      <div>
        <p className="text-sm font-bold text-gray-900 dark:text-white/90">이어서 편집할까요?</p>
        <p className="text-xs text-gray-500 dark:text-white/55 mt-1 leading-relaxed">
          저장한 일정은 마이페이지에서도 열 수 있어요. 계속 고치면 다음 저장은 이 일정에 덮어써요.
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={onLeave} className="flex-1">
          마이페이지로
        </Button>
        <Button variant="primary" onClick={onStay} className="flex-1">
          계속 편집
        </Button>
      </div>
    </div>
  </ModalOverlay>
);

export default SavedChoiceModal;
