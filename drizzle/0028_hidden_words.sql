CREATE TABLE `hidden_words` (
	`word` text PRIMARY KEY NOT NULL,
	`spelling` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
