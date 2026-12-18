ALTER TABLE "book_shares" ADD COLUMN "og_key" text;--> statement-breakpoint
ALTER TABLE "book_shares" ADD COLUMN "og_version" integer;--> statement-breakpoint
ALTER TABLE "book_shares" ADD COLUMN "og_hash" text;