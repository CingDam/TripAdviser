-- 신고 처리 관리자 기능 (2026-08-24)
-- synchronize: false 이므로 이 스크립트를 배포 전에 직접 실행한다.
--
-- 주의: tb_report는 기존 코드가 이미 사용 중이나 스키마 이력이 SQL에 없었다.
-- 운영 DB에 이미 있으면 CREATE는 건너뛰고 ALTER만 적용된다.

USE `tripit`;

-- 1. tb_report — 이력 보완 (이미 있으면 no-op)
CREATE TABLE IF NOT EXISTS `tb_report` (
  `report_num`    INT NOT NULL AUTO_INCREMENT,
  `reporter_num`  INT NOT NULL,
  `community_num` INT NULL,
  `comment_num`   INT NULL,
  `reason`        VARCHAR(200) NULL,
  `created_at`    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`report_num`),
  CONSTRAINT `fk_tb_report_tb_user`
    FOREIGN KEY (`reporter_num`) REFERENCES `tb_user` (`user_num`) ON DELETE CASCADE,
  CONSTRAINT `fk_tb_report_tb_community`
    FOREIGN KEY (`community_num`) REFERENCES `tb_community` (`community_num`) ON DELETE CASCADE,
  CONSTRAINT `fk_tb_report_tb_comment`
    FOREIGN KEY (`comment_num`) REFERENCES `tb_comment` (`comment_num`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- 2. 리뷰 신고 대상 추가
ALTER TABLE `tb_report`
  ADD COLUMN `review_num` INT NULL AFTER `comment_num`,
  ADD CONSTRAINT `fk_tb_report_tb_review`
    FOREIGN KEY (`review_num`) REFERENCES `tb_review` (`review_num`) ON DELETE CASCADE;

-- 3. 신고 처리 상태
--    MySQL은 NULL을 유니크 중복으로 보지 않으므로 uq_report만으로는 중복 신고를 막지 못한다.
--    실제 차단은 서비스의 사전 findOne 검사가 담당하고, 이 인덱스는 조회 성능용이다.
ALTER TABLE `tb_report`
  ADD COLUMN `is_handled` TINYINT(1) NOT NULL DEFAULT 0 AFTER `reason`,
  ADD COLUMN `handled_by` INT NULL AFTER `is_handled`,
  ADD COLUMN `handled_at` DATETIME NULL AFTER `handled_by`,
  ADD CONSTRAINT `fk_tb_report_handled_by`
    FOREIGN KEY (`handled_by`) REFERENCES `tb_user` (`user_num`) ON DELETE SET NULL;

-- 미처리 신고 목록 조회용 (is_handled=0 필터 + created_at 정렬)
CREATE INDEX `idx_report_pending` ON `tb_report` (`is_handled`, `created_at`);

-- 4. 소프트 삭제 — 신고 처리 시 물리 삭제 대신 가린다 (오판 복구 가능)
ALTER TABLE `tb_community` ADD COLUMN `deleted_at` DATETIME NULL;
ALTER TABLE `tb_comment`   ADD COLUMN `deleted_at` DATETIME NULL;
ALTER TABLE `tb_review`    ADD COLUMN `deleted_at` DATETIME NULL;
