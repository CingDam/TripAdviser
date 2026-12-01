// 도메인 규칙 위반 — 프레임워크(Nest)에 의존하지 않는 도메인 계층에서 던진다.
// AllExceptionsFilter가 400으로 바꿔 응답한다 (도메인은 HTTP를 모른다)
export class DomainRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainRuleError';
  }
}
