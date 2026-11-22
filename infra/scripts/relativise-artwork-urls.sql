-- Artwork written before the admin stored paths rather than absolute URLs.
--
-- A row holding `http://localhost:4000/uploads/x.png` sends every player's browser to its
-- own machine, so the image loads for whoever uploaded it and for nobody else. Only the
-- origin is dropped here; the filename, and so the file on disk, is untouched. Artwork
-- genuinely hosted elsewhere does not match `/uploads/` and is left alone.
BEGIN;

UPDATE "Banner"
   SET "imageUrl" = regexp_replace("imageUrl", '^https?://[^/]+(/uploads/)', '\1')
 WHERE "imageUrl" ~ '^https?://[^/]+/uploads/';

UPDATE "GameCatalogEntry"
   SET "thumbnailUrl" = regexp_replace("thumbnailUrl", '^https?://[^/]+(/uploads/)', '\1')
 WHERE "thumbnailUrl" ~ '^https?://[^/]+/uploads/';

UPDATE "GameCatalogEntry"
   SET "thumbnailUrl2" = regexp_replace("thumbnailUrl2", '^https?://[^/]+(/uploads/)', '\1')
 WHERE "thumbnailUrl2" ~ '^https?://[^/]+/uploads/';

UPDATE "GameVendor"
   SET "logoUrl" = regexp_replace("logoUrl", '^https?://[^/]+(/uploads/)', '\1')
 WHERE "logoUrl" ~ '^https?://[^/]+/uploads/';

UPDATE "User"
   SET "avatarUrl" = regexp_replace("avatarUrl", '^https?://[^/]+(/uploads/)', '\1')
 WHERE "avatarUrl" ~ '^https?://[^/]+/uploads/';

COMMIT;
