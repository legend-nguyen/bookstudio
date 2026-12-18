ALTER TABLE "book_messages" DROP CONSTRAINT "book_messages_body_check";--> statement-breakpoint
ALTER TABLE "book_messages" ADD COLUMN "voice_id" uuid;--> statement-breakpoint
ALTER TABLE "book_messages" ADD CONSTRAINT "book_messages_voice_id_audio_tracks_id_fk" FOREIGN KEY ("voice_id") REFERENCES "public"."audio_tracks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "book_messages_voice_uq" ON "book_messages" USING btree ("voice_id");--> statement-breakpoint
ALTER TABLE "book_messages" ADD CONSTRAINT "book_messages_body_check" CHECK (char_length("book_messages"."body") between 1 and 500 or ("book_messages"."voice_id" is not null and char_length("book_messages"."body") <= 500));