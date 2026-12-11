CREATE TABLE "book_stats" (
	"book_id" uuid PRIMARY KEY NOT NULL,
	"like_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "book_stats_like_count_check" CHECK ("book_stats"."like_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "user_like_sets" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"book_ids" uuid[] DEFAULT '{}' NOT NULL,
	CONSTRAINT "user_like_sets_book_ids_check" CHECK (cardinality("user_like_sets"."book_ids") <= 5000)
);
--> statement-breakpoint
ALTER TABLE "book_stats" ADD CONSTRAINT "book_stats_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_like_sets" ADD CONSTRAINT "user_like_sets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO "book_stats" ("book_id") SELECT "id" FROM "books" ON CONFLICT DO NOTHING;