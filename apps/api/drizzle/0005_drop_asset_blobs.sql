-- Phase 15b: the pre-15a image bytes now live in the bucket. Refuses while a row is left (never lose an image).
DO $$ DECLARE left_over boolean := false; BEGIN
  IF to_regclass('asset_blobs') IS NOT NULL THEN EXECUTE 'SELECT EXISTS (SELECT 1 FROM asset_blobs)' INTO left_over; END IF; -- dynamic: the table may be gone
  IF left_over THEN
    RAISE EXCEPTION 'asset_blobs not empty: run npm run assets:migrate-to-bucket -- --apply first';
  END IF;
END $$;--> statement-breakpoint
DROP TABLE IF EXISTS "asset_blobs" CASCADE;
