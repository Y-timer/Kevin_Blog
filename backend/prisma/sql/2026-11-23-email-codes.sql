-- 邮箱验证码功能：新增 email_verified 字段与 email_codes 表
-- 在已有数据库上手工执行（本项目未使用 prisma migrate 管理迁移历史）
-- 用法：mysql -u root -p KevinSpace < prisma/sql/2026-11-23-email-codes.sql

ALTER TABLE `users` ADD COLUMN `email_verified` BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS `email_codes` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `code_hash` VARCHAR(64) NOT NULL,
    `purpose` VARCHAR(32) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `expires_at` DATETIME(3) NOT NULL,
    `consumed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `email_codes_email_purpose_consumed_at_idx`(`email`, `purpose`, `consumed_at`),
    INDEX `email_codes_expires_at_idx`(`expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
