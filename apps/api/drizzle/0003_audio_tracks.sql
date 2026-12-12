CREATE TABLE "audio_tracks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"sha256" char(64) NOT NULL,
	"mime" text NOT NULL,
	"bytes" integer NOT NULL,
	"duration_ms" integer NOT NULL,
	"title" varchar(120) NOT NULL,
	"artist" varchar(120),
	"gain_db" real,
	"status" text DEFAULT 'pending' NOT NULL,
	"rights_confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audio_tracks_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "audio_tracks_owner_sha256_uq" UNIQUE("owner_id","sha256"),
	CONSTRAINT "audio_tracks_status_check" CHECK ("audio_tracks"."status" in ('pending', 'ready'))
);
--> statement-breakpoint
ALTER TABLE "audio_tracks" ADD CONSTRAINT "audio_tracks_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audio_tracks_owner_created_idx" ON "audio_tracks" USING btree ("owner_id","created_at" DESC NULLS LAST);