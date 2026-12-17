-- Remove premature Phase 15 demo authenticity columns from Post.
-- Detection results must not be published on posts (Constitution VI).

ALTER TABLE "Post" DROP COLUMN IF EXISTS "authenticityKind";
ALTER TABLE "Post" DROP COLUMN IF EXISTS "authenticityScore";
ALTER TABLE "Post" DROP COLUMN IF EXISTS "authenticityLabel";
ALTER TABLE "Post" DROP COLUMN IF EXISTS "provenanceTag";

DROP TYPE IF EXISTS "AuthenticityKind";
