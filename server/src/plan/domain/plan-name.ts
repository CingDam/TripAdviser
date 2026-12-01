// 일정 제목 규칙 — tb_plan.plan_name VARCHAR(45)
export const PLAN_NAME_MAX = 45;
const COPY_SUFFIX = ' (복사본)';

// 복제본 제목 — 원본 끝에 "(복사본)"을 붙이되 45자를 넘기지 않게 원본 쪽을 줄인다.
// 예전엔 그대로 이어 붙여, 40자 넘는 제목의 일정을 가져오면 DB 길이 초과로 500이 났다
export function copiedPlanName(original: string): string {
  const base = original.trim();
  if (base.length + COPY_SUFFIX.length <= PLAN_NAME_MAX)
    return base + COPY_SUFFIX;
  return (
    base.slice(0, PLAN_NAME_MAX - COPY_SUFFIX.length - 1).trimEnd() +
    '…' +
    COPY_SUFFIX
  );
}
