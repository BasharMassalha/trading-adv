-- AlterTable
ALTER TABLE "AnalyticsSession" ADD COLUMN "hasReplay" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AnalyticsSession" ADD COLUMN "replayEventCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "SessionReplayChunk" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "events" JSONB NOT NULL,
    "eventCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SessionReplayChunk_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AnalyticsSession_hasReplay_lastSeenAt_idx" ON "AnalyticsSession"("hasReplay", "lastSeenAt");

-- CreateIndex
CREATE INDEX "SessionReplayChunk_sessionId_seq_idx" ON "SessionReplayChunk"("sessionId", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "SessionReplayChunk_sessionId_seq_key" ON "SessionReplayChunk"("sessionId", "seq");

-- AddForeignKey
ALTER TABLE "SessionReplayChunk" ADD CONSTRAINT "SessionReplayChunk_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AnalyticsSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
