-- 注册改为「先验证邮箱再建号」：新增待注册暂存表
-- 用法：mysql -u root -p KevinSpace < prisma/sql/2026-11-23-pending-registrations.sql

CREATE TABLE IF NOT EXISTS `pending_registrations` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `username` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(191) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `pending_registrations_email_key`(`email`),
    INDEX `pending_registrations_expires_at_idx`(`expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
