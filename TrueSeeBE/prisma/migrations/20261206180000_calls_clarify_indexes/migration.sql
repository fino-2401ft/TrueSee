-- Align Call indexes with clarified Phase 14 data-model (per-user busy + per-DM history).

DROP INDEX IF EXISTS "Call_callerId_createdAt_idx";
DROP INDEX IF EXISTS "Call_calleeId_createdAt_idx";
DROP INDEX IF EXISTS "Call_conversationId_createdAt_idx";

CREATE UNIQUE INDEX IF NOT EXISTS "Call_livekitRoomName_key" ON "Call"("livekitRoomName");
CREATE INDEX IF NOT EXISTS "Call_callerId_status_idx" ON "Call"("callerId", "status");
CREATE INDEX IF NOT EXISTS "Call_calleeId_status_idx" ON "Call"("calleeId", "status");
CREATE INDEX IF NOT EXISTS "Call_conversationId_createdAt_id_idx" ON "Call"("conversationId", "createdAt" DESC, "id" DESC);
