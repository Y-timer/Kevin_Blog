-- Apply once to the existing MySQL 8 schema before starting the new backend.
CREATE TABLE `manuscripts` (
  `id` VARCHAR(191) NOT NULL,
  `author_id` VARCHAR(191) NOT NULL,
  `post_id` VARCHAR(191) NULL,
  `title` TEXT NOT NULL,
  `payload` JSON NOT NULL,
  `state` VARCHAR(191) NOT NULL DEFAULT 'DRAFT',
  `revision` INTEGER NOT NULL DEFAULT 1,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `manuscripts_author_id_post_id_key` (`author_id`, `post_id`),
  INDEX `manuscripts_state_updated_at_idx` (`state`, `updated_at`),
  CONSTRAINT `manuscripts_author_id_fkey` FOREIGN KEY (`author_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `manuscripts_post_id_fkey` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
