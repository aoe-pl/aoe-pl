-- AlterEnum
ALTER TYPE "StreamType" ADD VALUE 'RECORDED';

-- Live stream links now come from the streamer's profile; allow an optional
-- permanent VOD/recording link on the match stream instead.
ALTER TABLE "TournamentMatchStream"
DROP COLUMN "streamUrl",
ADD COLUMN "vodUrl" TEXT;

-- Admin coverage markers were replaced by user-scheduled stream entries.
ALTER TABLE "TournamentMatch" DROP COLUMN "adminStreamStatus";

-- DropEnum
DROP TYPE "AdminStreamStatus";
