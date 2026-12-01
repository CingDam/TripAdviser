-- 장소 메모 (2026-12-02)
-- synchronize: false 이므로 이 스크립트를 배포 전에 직접 실행한다.

USE `tripit`;

-- 작성자만 보는 장소 메모 — 공개 일정·게시글·복제 응답에서는 서버가 지운다
ALTER TABLE `tb_day_plan`
  ADD COLUMN `memo` VARCHAR(200) NULL AFTER `tel`;
