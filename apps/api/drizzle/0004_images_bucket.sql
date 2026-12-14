ALTER TABLE "assets" ADD COLUMN "storage_key" text;--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "thumb_key" text;--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "thumb_bytes" integer;--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "source_sha256" char(64);--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "format" text DEFAULT 'webp' NOT NULL;--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "status" text DEFAULT 'ready' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "assets_owner_source_sha256_uq" ON "assets" USING btree ("owner_id","source_sha256") WHERE "assets"."source_sha256" is not null;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_storage_key_unique" UNIQUE("storage_key");--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_status_check" CHECK ("assets"."status" in ('pending', 'ready'));--> statement-breakpoint
UPDATE "assets" SET "format" = replace("mime", 'image/', '') WHERE "storage_key" IS NULL;
