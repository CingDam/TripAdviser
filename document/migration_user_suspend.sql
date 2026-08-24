-- 회원 정지 (2026-08-24)
-- synchronize: false 이므로 이 스크립트를 배포 전에 직접 실행한다.

USE `tripit`;

-- 정지 만료 시각 — NULL이면 정상, 미래 시각이면 로그인 차단
-- 영구 정지는 먼 미래 날짜로 설정한다 (별도 플래그 없이 판정 로직을 하나로 유지)
ALTER TABLE `tb_user`
  ADD COLUMN `suspended_until` DATETIME NULL AFTER `role`;
