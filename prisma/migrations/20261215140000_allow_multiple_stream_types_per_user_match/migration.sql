-- DropIndex
DROP INDEX "TournamentMatchStream_tournamentMatchId_streamerId_key";

-- CreateIndex
CREATE UNIQUE INDEX "TournamentMatchStream_tournamentMatchId_streamerId_streamType_key" ON "TournamentMatchStream"("tournamentMatchId", "streamerId", "streamType");
