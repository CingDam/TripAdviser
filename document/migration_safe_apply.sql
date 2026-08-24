-- 관리자 기능 스키마 일괄 적용 (2026-08-24) — 몇 번 실행해도 안전하다
--
-- MySQL은 ADD COLUMN에 IF NOT EXISTS를 지원하지 않아, 이미 적용된 DB에서
-- 그냥 ALTER를 돌리면 "Duplicate column name" 에러로 중간에 멈춘다.
-- 여기서는 INFORMATION_SCHEMA로 존재 여부를 확인한 뒤 없을 때만 실행한다.
--
-- migration_admin.sql / migration_report.sql / migration_user_suspend.sql을
-- 어디까지 실행했는지 모를 때 이 파일 하나만 돌리면 된다.

USE `tripit`;

-- 컬럼이 없을 때만 ALTER를 실행하는 헬퍼
DROP PROCEDURE IF EXISTS `add_column_if_missing`;
DELIMITER $$
CREATE PROCEDURE `add_column_if_missing`(
  IN p_table  VARCHAR(64),
  IN p_column VARCHAR(64),
  IN p_ddl    TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = p_table
      AND COLUMN_NAME  = p_column
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN ', p_ddl);
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
    SELECT CONCAT('added: ', p_table, '.', p_column) AS result;
  ELSE
    SELECT CONCAT('skip (exists): ', p_table, '.', p_column) AS result;
  END IF;
END$$

-- 제약(FK/인덱스)이 없을 때만 추가
DROP PROCEDURE IF EXISTS `add_constraint_if_missing`$$
CREATE PROCEDURE `add_constraint_if_missing`(
  IN p_table VARCHAR(64),
  IN p_name  VARCHAR(64),
  IN p_ddl   TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA    = DATABASE()
      AND TABLE_NAME      = p_table
      AND CONSTRAINT_NAME = p_name
  ) AND NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = p_table
      AND INDEX_NAME   = p_name
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', p_table, '` ADD ', p_ddl);
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
    SELECT CONCAT('added: ', p_table, '.', p_name) AS result;
  ELSE
    SELECT CONCAT('skip (exists): ', p_table, '.', p_name) AS result;
  END IF;
END$$
DELIMITER ;

-- -----------------------------------------------------
-- 1. tb_user — 권한 / 정지
-- -----------------------------------------------------
CALL add_column_if_missing('tb_user', 'role',
  "`role` ENUM('user','admin') NOT NULL DEFAULT 'user' AFTER `is_verified`");

CALL add_column_if_missing('tb_user', 'suspended_until',
  "`suspended_until` DATETIME NULL AFTER `role`");

-- -----------------------------------------------------
-- 2. tb_admin_log — 관리자 감사 로그
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS `tb_admin_log` (
  `log_num`     INT NOT NULL AUTO_INCREMENT,
  `admin_num`   INT NULL,
  `action`      VARCHAR(100) NOT NULL,
  `target_type` VARCHAR(30) NULL,
  `target_num`  INT NULL,
  `reason`      VARCHAR(255) NULL,
  `created_at`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`log_num`),
  INDEX `idx_admin_log_created_at` (`created_at` DESC),
  INDEX `fk_tb_admin_log_tb_user_idx` (`admin_num` ASC),
  -- 관리자 계정이 삭제돼도 로그는 보존한다
  CONSTRAINT `fk_tb_admin_log_tb_user`
    FOREIGN KEY (`admin_num`) REFERENCES `tb_user` (`user_num`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- 3. tb_report — 신고 (테이블은 이전부터 존재, 처리용 컬럼만 추가)
-- -----------------------------------------------------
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

CALL add_column_if_missing('tb_report', 'review_num',
  "`review_num` INT NULL AFTER `comment_num`");

CALL add_column_if_missing('tb_report', 'is_handled',
  "`is_handled` TINYINT(1) NOT NULL DEFAULT 0 AFTER `reason`");

CALL add_column_if_missing('tb_report', 'handled_by',
  "`handled_by` INT NULL AFTER `is_handled`");

CALL add_column_if_missing('tb_report', 'handled_at',
  "`handled_at` DATETIME NULL AFTER `handled_by`");

CALL add_constraint_if_missing('tb_report', 'fk_tb_report_tb_review',
  "CONSTRAINT `fk_tb_report_tb_review` FOREIGN KEY (`review_num`) REFERENCES `tb_review` (`review_num`) ON DELETE CASCADE");

CALL add_constraint_if_missing('tb_report', 'fk_tb_report_handled_by',
  "CONSTRAINT `fk_tb_report_handled_by` FOREIGN KEY (`handled_by`) REFERENCES `tb_user` (`user_num`) ON DELETE SET NULL");

-- 미처리 신고 목록 조회용 (is_handled=0 필터 + created_at 정렬)
CALL add_constraint_if_missing('tb_report', 'idx_report_pending',
  "INDEX `idx_report_pending` (`is_handled`, `created_at`)");

-- -----------------------------------------------------
-- 4. 소프트 삭제 — 신고 처리 시 물리 삭제 대신 가린다 (오판 복구 가능)
-- -----------------------------------------------------
CALL add_column_if_missing('tb_community', 'deleted_at', "`deleted_at` DATETIME NULL");
CALL add_column_if_missing('tb_comment',   'deleted_at', "`deleted_at` DATETIME NULL");
CALL add_column_if_missing('tb_review',    'deleted_at', "`deleted_at` DATETIME NULL");

-- -----------------------------------------------------
-- 5. 초기 SQL 누락분 보완 — 이번 작업과 무관하게 예전부터 빠져 있던 컬럼
--    운영 DB에는 이미 있을 가능성이 높다 (있으면 skip된다)
-- -----------------------------------------------------
-- 게시글에 첨부한 일정. 원본 plan이 삭제되면 첨부만 끊고 게시글은 유지한다
CALL add_column_if_missing('tb_community', 'plan_num',
  "`plan_num` INT NULL AFTER `city_num`");

CALL add_constraint_if_missing('tb_community', 'fk_tb_community_tb_plan',
  "CONSTRAINT `fk_tb_community_tb_plan` FOREIGN KEY (`plan_num`) REFERENCES `tb_plan` (`plan_num`) ON DELETE SET NULL ON UPDATE CASCADE");

CALL add_column_if_missing('tb_comment', 'updated_at',
  "`updated_at` DATETIME NULL DEFAULT NOW() ON UPDATE NOW()");

-- 헬퍼는 남겨두지 않는다
DROP PROCEDURE IF EXISTS `add_column_if_missing`;
DROP PROCEDURE IF EXISTS `add_constraint_if_missing`;

-- -----------------------------------------------------
-- 5. 관리자 승격 — 아래 이메일을 본인 것으로 바꿔 직접 실행한다
--    API로 제공하지 않는다 (권한 상승 취약점 차단)
-- -----------------------------------------------------
-- UPDATE `tb_user` SET `role` = 'admin' WHERE `email` = '본인이메일';

-- 적용 결과 확인
SELECT TABLE_NAME, COLUMN_NAME
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND (
    (TABLE_NAME = 'tb_user'   AND COLUMN_NAME IN ('role','suspended_until')) OR
    (TABLE_NAME = 'tb_report' AND COLUMN_NAME IN ('review_num','is_handled','handled_by','handled_at')) OR
    (COLUMN_NAME = 'deleted_at' AND TABLE_NAME IN ('tb_community','tb_comment','tb_review'))
  )
ORDER BY TABLE_NAME, COLUMN_NAME;
