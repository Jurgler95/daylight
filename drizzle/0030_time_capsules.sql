CREATE TABLE `time_capsule_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`capsule_id` integer NOT NULL,
	`kind` text NOT NULL,
	`text` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`outcome` text,
	`answer` text,
	FOREIGN KEY (`capsule_id`) REFERENCES `time_capsules`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `time_capsule_items_capsule` ON `time_capsule_items` (`capsule_id`);--> statement-breakpoint
CREATE TABLE `time_capsule_photos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`capsule_id` integer NOT NULL,
	`file_name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`capsule_id`) REFERENCES `time_capsules`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `time_capsule_photos_file` ON `time_capsule_photos` (`file_name`);--> statement-breakpoint
CREATE INDEX `time_capsule_photos_capsule` ON `time_capsule_photos` (`capsule_id`);--> statement-breakpoint
CREATE TABLE `time_capsules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`body` text NOT NULL,
	`written_on` text NOT NULL,
	`open_on` text NOT NULL,
	`opened_at` text,
	`deferred` integer DEFAULT false NOT NULL,
	`reply_to` integer,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`reply_to`) REFERENCES `time_capsules`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
ALTER TABLE `settings` ADD `capsule_new_year_done` integer;