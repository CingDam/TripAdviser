import { createContext } from 'react';

// place_id → 영업시간 충돌 안내 문구. PlanContainer가 채우고 PlaceItem이 읽는다
// (장소 카드가 그려지는 경로가 여러 갈래라 props로 내려보내는 대신 context로 둔다)
export const HoursWarningContext = createContext<Record<string, string>>({});
