import Image from 'next/image';
import Link from 'next/link';
import { CITY_TAGS, type CityDto } from '@/constants/cities';

// 도시 사진 카드 — 메인 가로 목록·여행지 목록·커뮤니티 목적지가 같이 쓴다.
// 사진(Pexels, DB imageUrl)이 있으면 사진 위 아래쪽 어둡게 깔고 흰 글자,
// 없으면 그라데이션으로 꾸미지 않고 중립 배경 위에 도시 이름을 본문 색으로 보여준다
type Size = 'lg' | 'md' | 'sm';

const ASPECT: Record<Size, string> = {
  lg: 'aspect-[4/5]',
  md: 'aspect-[4/5]',
  sm: 'aspect-[16/10]',
};
const TITLE: Record<Size, string> = {
  lg: 'text-2xl',
  md: 'text-lg',
  sm: 'text-sm',
};

export const cityPlanHref = (city: Pick<CityDto, 'cityName' | 'lat' | 'lng'>) =>
  `/plan?q=${encodeURIComponent(city.cityName)}&lat=${city.lat}&lng=${city.lng}`;

const CityPhotoCard = ({
  city,
  href,
  onClick,
  size = 'md',
  sizes,
  priority = false,
  showMeta = true,
}: {
  city: CityDto;
  // 링크 카드 — onClick과 둘 중 하나
  href?: string;
  onClick?: () => void;
  size?: Size;
  // next/image sizes — 화면 폭별 카드 너비
  sizes: string;
  priority?: boolean;
  showMeta?: boolean;
}) => {
  const tag = CITY_TAGS[city.cityName];
  const hasPhoto = Boolean(city.imageUrl);

  const body = (
    <>
      {hasPhoto ? (
        <>
          <Image
            src={city.imageUrl!}
            alt=""
            fill
            sizes={sizes}
            priority={priority}
            className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
          {/* 글자 읽기용 — 사진 아래쪽만 어둡게 */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
        </>
      ) : (
        <div className="absolute inset-0 bg-[#EEF3F8] dark:bg-[#2c2c2e]" />
      )}

      <div
        className={`absolute inset-x-0 bottom-0 p-4 text-left ${hasPhoto ? 'text-white' : 'text-[#0f172a] dark:text-white'}`}
      >
        <p className={`${TITLE[size]} font-bold leading-tight tracking-tight`}>{city.cityName}</p>
        {showMeta && (
          <p className={`mt-1 text-xs ${hasPhoto ? 'text-white/80' : 'text-[#0f172a]/65 dark:text-white/60'}`}>
            {city.country}
            {tag && size !== 'sm' && <> · {tag}</>}
            {city.planCount > 0 && size === 'lg' && <> · 일정 {city.planCount.toLocaleString()}개</>}
          </p>
        )}
      </div>
    </>
  );

  const className = `group relative block overflow-hidden rounded-2xl ${ASPECT[size]} w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#1c1c1e]`;

  if (href) {
    return (
      <Link href={href} className={className} aria-label={`${city.cityName} 일정 만들기`}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={`${className} cursor-pointer`}>
      {body}
    </button>
  );
};

export default CityPhotoCard;
