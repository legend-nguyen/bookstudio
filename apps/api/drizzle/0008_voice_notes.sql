ALTER TABLE "audio_tracks" ADD COLUMN "kind" text DEFAULT 'music' NOT NULL;--> statement-breakpoint
ALTER TABLE "audio_tracks" ADD COLUMN "peaks" smallint[];--> statement-breakpoint
ALTER TABLE "audio_tracks" ADD CONSTRAINT "audio_tracks_kind_check" CHECK ("audio_tracks"."kind" in ('music', 'voice'));