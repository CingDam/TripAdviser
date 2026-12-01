// 장소 메모는 작성자만 본다 — 예약 번호·연락처 같은 개인 정보가 들어가기 쉽다.
// 공개 일정 조회·게시글 첨부 일정·남의 일정 복제처럼 작성자 밖으로 나가는 경로는 이 함수로 지운다
export function withoutMemos<T extends { memo?: string | null }>(
  stops: T[] | undefined,
): void {
  stops?.forEach((s) => {
    s.memo = null;
  });
}
