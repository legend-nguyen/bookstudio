CREATE TABLE "share_unlock_fails" (
	"book_id" uuid NOT NULL,
	"ip" text NOT NULL,
	"fails" integer DEFAULT 0 NOT NULL,
	"since" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "share_unlock_fails_book_id_ip_pk" PRIMARY KEY("book_id","ip")
);
--> statement-breakpoint
ALTER TABLE "share_unlock_fails" ADD CONSTRAINT "share_unlock_fails_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- voice notes now need the rights checkbox to play on share links; the ones recorded before keep playing
UPDATE "audio_tracks" SET "rights_confirmed_at" = "created_at" WHERE "kind" = 'voice' AND "rights_confirmed_at" IS NULL;
