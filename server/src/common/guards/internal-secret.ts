import { timingSafeEqual } from 'crypto';
import { Request } from 'express';

// ai-server → Nest 내부 호출 판별 — X-Internal-Secret 헤더가 INTERNAL_SECRET과 같은지.
// secret이 비어 있으면(로컬 개발) 내부 호출로 보지 않는다
export const isInternalRequest = (
  req: Request,
  secret: string | undefined,
): boolean => {
  if (!secret) return false;
  const header = req.headers['x-internal-secret'];
  if (typeof header !== 'string') return false;
  const a = Buffer.from(header);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
};
