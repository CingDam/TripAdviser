import { MapPin, Star } from 'lucide-react';
import type { Attraction } from './cityHubTypes';

// ── 관광지 카드 ─────────────────────────────────────────────────────────────

export function AttractionsCardSkeleton() {
  return (
    <div className="bg-white dark:bg-[#2c2c2e] rounded-3xl p-5 border border-gray-100 dark:border-white/8">
      <div className="skeleton h-4 w-28 rounded-full mb-4" />
      {[1, 2, 3].map((i) => (
        <div key={i} className="skeleton h-16 w-full rounded-xl mb-3" />
      ))}
    </div>
  );
}

export default function AttractionsCard({ attractions }: { attractions: Attraction[] }) {
  if (attractions.length === 0) return null;
  return (
    <div className="bg-white dark:bg-[#2c2c2e] rounded-3xl p-5 border border-gray-100 dark:border-white/8 shadow-sm">
      <h3 className="text-sm font-bold text-gray-900 dark:text-white/90 mb-4 flex items-center gap-2">
        <MapPin size={15} className="text-[#2563EB] dark:text-[#60A5FA]" />
        추천 관광지
      </h3>
      <div className="flex flex-col gap-3">
        {attractions.map((place, i) => (
          <div
            key={i}
            className={`flex gap-3 items-start ${
              i < attractions.length - 1 ? 'pb-3 border-b border-gray-50 dark:border-white/5' : ''
            }`}
          >
            {place.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={place.photo}
                alt={place.name}
                loading="lazy"
                className="w-14 h-14 rounded-xl object-cover flex-shrink-0 border border-gray-100 dark:border-white/8"
              />
            ) : (
              <div className="w-14 h-14 rounded-xl bg-gray-100 dark:bg-white/5 flex-shrink-0 flex items-center justify-center">
                <MapPin size={16} className="text-gray-300 dark:text-white/55" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-gray-800 dark:text-white/80 line-clamp-1">
                {place.name}
              </p>
              {place.rating !== undefined && (
                <p className="text-xs text-amber-500 flex items-center gap-0.5 mt-0.5">
                  <Star size={10} className="fill-current" />
                  {place.rating.toFixed(1)}
                </p>
              )}
              {place.vicinity && (
                <p className="text-[11px] text-gray-500 dark:text-white/55 line-clamp-1 mt-0.5">
                  {place.vicinity}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
