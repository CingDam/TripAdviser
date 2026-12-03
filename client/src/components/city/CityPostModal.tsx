'use client';
import type { ChangeEvent, Dispatch, SetStateAction } from 'react';
import { ImagePlus, MapPin, X } from 'lucide-react';
import Button from '@/components/common/Button';
import ModalOverlay from '@/components/common/ModalOverlay';

interface CityPostModalProps {
  cityName: string;
  title: string;
  content: string;
  images: File[];
  isSubmitting: boolean;
  onTitleChange: (value: string) => void;
  onContentChange: (value: string) => void;
  setImages: Dispatch<SetStateAction<File[]>>;
  onImageSelect: (e: ChangeEvent<HTMLInputElement>) => void;
  onClose: () => void;
  onSubmit: () => void;
}

// ── 글쓰기 모달 ─────────────────────────────────────────────────────────────

export default function CityPostModal({
  cityName,
  title,
  content,
  images,
  isSubmitting,
  onTitleChange,
  onContentChange,
  setImages,
  onImageSelect,
  onClose,
  onSubmit,
}: CityPostModalProps) {
  return (
    <ModalOverlay label="새 글 작성" onClose={onClose}>
      <div
        className="relative w-full max-w-lg max-h-full overflow-y-auto bg-white dark:bg-[#2c2c2e] rounded-3xl shadow-2xl p-6 flex flex-col gap-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white/90">새 글 작성</h2>
            {/* 현재 도시가 자동 선택됨을 표시 */}
            <p className="text-xs text-[#2563EB] dark:text-[#60A5FA] mt-0.5 flex items-center gap-1">
              <MapPin size={10} />
              {cityName}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="닫기"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-100 dark:text-white/55 dark:hover:text-white/70 dark:hover:bg-white/8 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-gray-500 dark:text-white/55">제목</label>
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="제목을 입력하세요"
            maxLength={100}
            className="w-full px-4 py-2.5 text-sm rounded-xl bg-gray-50 dark:bg-[#1c1c1e] border border-gray-200 dark:border-white/8 text-gray-900 dark:text-white/90 placeholder:text-gray-500 dark:placeholder:text-white/55 outline-none focus:ring-2 focus:ring-[#2563EB]/30 dark:focus:ring-[#60A5FA]/40 transition-surface"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-gray-500 dark:text-white/55">내용</label>
          <textarea
            value={content}
            onChange={(e) => onContentChange(e.target.value)}
            placeholder="여행 이야기를 자유롭게 작성해보세요"
            rows={6}
            className="w-full px-4 py-2.5 text-sm rounded-xl bg-gray-50 dark:bg-[#1c1c1e] border border-gray-200 dark:border-white/8 text-gray-900 dark:text-white/90 placeholder:text-gray-500 dark:placeholder:text-white/55 outline-none focus:ring-2 focus:ring-[#2563EB]/30 dark:focus:ring-[#60A5FA]/40 transition-surface resize-none leading-relaxed"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label className="text-xs font-semibold text-gray-500 dark:text-white/55">
            이미지 <span className="font-normal text-gray-500 dark:text-white/55">(선택 · 최대 5장)</span>
          </label>
          {images.length > 0 && (
            <div className="flex gap-2 flex-wrap">
              {images.map((file, i) => (
                <div key={i} className="relative w-20 h-20 rounded-xl overflow-hidden border border-gray-200 dark:border-white/8 group flex-shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={URL.createObjectURL(file)} alt={file.name} className="w-full h-full object-cover" />
                  <button
                    onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                    className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {images.length < 5 && (
            <label className="flex items-center gap-2 w-fit px-3 py-2 rounded-xl border border-dashed border-gray-300 dark:border-white/15 text-xs text-gray-500 dark:text-white/55 hover:border-[#2563EB] hover:text-[#2563EB] dark:hover:border-[#60A5FA]/40 dark:hover:text-[#60A5FA] transition-colors cursor-pointer">
              <ImagePlus size={14} />
              사진 추가
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={onImageSelect}
              />
            </label>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>취소</Button>
          <Button variant="primary" onClick={onSubmit} disabled={isSubmitting}>
            {isSubmitting ? '등록 중...' : '등록'}
          </Button>
        </div>
      </div>
    </ModalOverlay>
  );
}
