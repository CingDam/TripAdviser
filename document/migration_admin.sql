-- 관리자 권한 기반 + 감사 로그 (2026-08-24)
-- synchronize: false 이므로 엔티티 변경이 DB에 자동 반영되지 않는다. 이 스크립트를 직접 실행한다.

USE `tripit`;

-- 1. 사용자 권한 컬럼
--    기존 행은 모두 DEFAULT 'user'로 채워진다
ALTER TABLE `tb_user`
  ADD COLUMN `role` ENUM('user','admin') NOT NULL DEFAULT 'user' AFTER `is_verified`;

-- 2. 관리자 감사 로그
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
    FOREIGN KEY (`admin_num`)
    REFERENCES `tb_user` (`user_num`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- 3. 관리자 승격 — API로 제공하지 않는다. 아래를 직접 실행한다
-- UPDATE `tb_user` SET `role` = 'admin' WHERE `email` = '관리자이메일';
