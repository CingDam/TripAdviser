import { Landmark, UtensilsCrossed, Coffee, ShoppingBag, Trees, Drama, BedDouble, Wine, TramFront, Bike, MapPin } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

// 장소 종류 → 아이콘. 이모지는 기기마다 모양·크기가 달라 사이트의 다른 아이콘(lucide)과 어긋나서 이걸로 통일한다
const ICONS: Record<string, LucideIcon> = {
  관광지: Landmark,
  식당: UtensilsCrossed,
  카페: Coffee,
  쇼핑: ShoppingBag,
  자연: Trees,
  문화: Drama,
  호텔: BedDouble,
  바: Wine,
  교통: TramFront,
  액티비티: Bike,
};

const CategoryIcon = ({ category, size = 14, className = '' }: { category?: string | null; size?: number; className?: string }) => {
  const Icon = (category && ICONS[category]) || MapPin;
  return <Icon size={size} className={className} aria-hidden />;
};

export default CategoryIcon;
