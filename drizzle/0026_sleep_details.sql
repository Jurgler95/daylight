ALTER TABLE `health_days` ADD `deep_minutes` integer;--> statement-breakpoint
ALTER TABLE `health_days` ADD `rem_minutes` integer;--> statement-breakpoint
ALTER TABLE `health_days` ADD `light_minutes` integer;--> statement-breakpoint
ALTER TABLE `health_days` ADD `awake_minutes` integer;--> statement-breakpoint
ALTER TABLE `health_days` ADD `sleep_start` integer;--> statement-breakpoint
ALTER TABLE `health_days` ADD `sleep_end` integer;--> statement-breakpoint
UPDATE `settings` SET `health_synced_from` = NULL;
