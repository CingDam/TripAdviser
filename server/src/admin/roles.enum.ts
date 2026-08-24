// 사용자 권한 — tb_user.role 컬럼과 1:1 대응
// 관리자 승격은 API로 제공하지 않는다. DB에서 직접 UPDATE한다 (권한 상승 취약점 차단)
export enum Role {
  User = 'user',
  Admin = 'admin',
}
