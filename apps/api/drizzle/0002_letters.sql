CREATE TABLE "book_messages" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "book_messages_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"book_id" uuid NOT NULL,
	"sender_id" uuid NOT NULL,
	"body" text NOT NULL,
	"allow_public" boolean DEFAULT false NOT NULL,
	"visibility" text DEFAULT 'private' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone,
	CONSTRAINT "book_messages_body_check" CHECK (char_length("book_messages"."body") between 1 and 500),
	CONSTRAINT "book_messages_visibility_check" CHECK ("book_messages"."visibility" in ('private', 'pending', 'public') and ("book_messages"."visibility" = 'private' or "book_messages"."allow_public"))
);
--> statement-breakpoint
CREATE TABLE "user_blocks" (
	"owner_id" uuid NOT NULL,
	"blocked_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_blocks_owner_id_blocked_id_pk" PRIMARY KEY("owner_id","blocked_id")
);
--> statement-breakpoint
ALTER TABLE "book_shares" ADD COLUMN "guestbook_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "book_shares" ADD COLUMN "guestbook_auto_approve" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "book_stats" ADD COLUMN "message_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "book_stats" ADD COLUMN "unread_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "book_stats" ADD COLUMN "pending_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "book_stats" ADD COLUMN "public_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "book_messages" ADD CONSTRAINT "book_messages_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "book_messages" ADD CONSTRAINT "book_messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocked_id_users_id_fk" FOREIGN KEY ("blocked_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "book_messages_book_created_idx" ON "book_messages" USING btree ("book_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "book_messages_public_idx" ON "book_messages" USING btree ("book_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "book_messages"."visibility" = 'public';--> statement-breakpoint
CREATE INDEX "book_messages_unread_idx" ON "book_messages" USING btree ("book_id") WHERE "book_messages"."read_at" is null;--> statement-breakpoint
CREATE INDEX "book_messages_sender_created_idx" ON "book_messages" USING btree ("sender_id","created_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "book_stats" ADD CONSTRAINT "book_stats_letter_counts_check" CHECK ("book_stats"."message_count" >= 0 and "book_stats"."unread_count" >= 0 and "book_stats"."pending_count" >= 0 and "book_stats"."public_count" >= 0);