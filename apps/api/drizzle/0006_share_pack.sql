ALTER TABLE "book_shares" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "book_shares" ADD COLUMN "password_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "book_shares" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "book_stats" ADD COLUMN "view_count" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "book_stats" ADD COLUMN "last_viewed_at" timestamp with time zone;