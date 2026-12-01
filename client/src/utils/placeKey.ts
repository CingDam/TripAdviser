import type { GooglePlace } from '@/store/usePlanStore';

// 일정에 들어간 장소 하나하나를 구분하는 값 — 같은 장소(place_id)를 여러 번 넣을 수 있어 place_id로는 못 가른다.
// uid가 없는 항목(스토어를 거치기 전 임시 배열)은 place_id로 대신한다
export const placeKey = (p: GooglePlace): string => p.uid ?? p.place_id;

// 화면 안에서만 유일하면 된다(저장하지 않음) — crypto.randomUUID는 http(휴대폰으로 연 로컬 개발 서버)에서 없어 쓰지 않는다
let seq = 0;
const newUid = () => `p${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const withUid = (p: GooglePlace): GooglePlace => (p.uid ? p : { ...p, uid: newUid() });
