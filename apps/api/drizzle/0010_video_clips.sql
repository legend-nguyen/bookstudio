CREATE TABLE "video_clips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"sha256" char(64) NOT NULL,
	"source_sha256" char(64) NOT NULL,
	"bytes" integer NOT NULL,
	"duration_ms" integer NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"has_audio" boolean NOT NULL,
	"poster_asset_id" uuid,
	"status" text DEFAULT 'pending' NOT NULL,
	"rights_confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "video_clips_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "video_clips_owner_sha256_uq" UNIQUE("owner_id","sha256"),
	CONSTRAINT "video_clips_status_check" CHECK ("video_clips"."status" in ('pending', 'ready'))
);
--> statement-breakpoint
ALTER TABLE "video_clips" ADD CONSTRAINT "video_clips_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_clips" ADD CONSTRAINT "video_clips_poster_asset_id_assets_id_fk" FOREIGN KEY ("poster_asset_id") REFERENCES "public"."assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "video_clips_owner_created_idx" ON "video_clips" USING btree ("owner_id","created_at" DESC NULLS LAST);