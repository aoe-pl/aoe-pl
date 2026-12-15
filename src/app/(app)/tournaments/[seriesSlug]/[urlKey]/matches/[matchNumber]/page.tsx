import { MatchApprovalPanel } from "@/components/tournaments/matches/match-approval-panel";
import { MatchDateLabel } from "@/components/tournaments/matches/match-date-label";
import { MatchDraftsPanel } from "@/components/tournaments/matches/match-drafts-panel";
import {
  MatchGamesTable,
  type MatchGameRow,
} from "@/components/tournaments/matches/match-games-table";
import { MatchRecordingsPanel } from "@/components/tournaments/matches/match-recordings-panel";
import { MatchSchedulePanel } from "@/components/tournaments/matches/match-schedule-panel";
import { MatchScoreboard } from "@/components/tournaments/matches/match-scoreboard";
import { MatchSpoilerProvider } from "@/components/tournaments/matches/match-spoiler-context";
import { MatchSpoilerToggle } from "@/components/tournaments/matches/match-spoiler-toggle";
import { MatchStreamPanel } from "@/components/tournaments/matches/match-stream-panel";
import { MatchStreamRemoveButton } from "@/components/tournaments/matches/match-stream-remove-button";
import { STREAM_TYPE_META } from "@/components/tournaments/matches/stream-type-meta";
import { parsePresetKey } from "@/lib/aoe2cm";
import { formatMatchModeName } from "@/lib/helpers/match-mode";
import { isTournamentReadOnly } from "@/lib/helpers/tournament-lock";
import { getTournament } from "@/lib/helpers/tournament-page-data";
import { tournamentMatchRepository } from "@/lib/repositories/tournamentMatchRepository";
import { usersRepository } from "@/lib/repositories/usersRepository";
import { getPlayerProfileIdFromCompanionUrl, toAbsoluteUrl } from "@/lib/utils";
import { auth } from "@/server/auth";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

function isSameMinute(a: Date | null, b: Date | null) {
  return (
    a !== null &&
    b !== null &&
    Math.floor(a.getTime() / 60_000) === Math.floor(b.getTime() / 60_000)
  );
}

export default async function TournamentMatchPage({
  params,
}: {
  params: Promise<{ seriesSlug: string; urlKey: string; matchNumber: string }>;
}) {
  const { seriesSlug, urlKey, matchNumber } = await params;

  const [match, session, t, tGlobal] = await Promise.all([
    tournamentMatchRepository.getTournamentMatchByNumber(Number(matchNumber)),
    auth(),
    getTranslations("tournament.matches"),
    getTranslations(),
  ]);

  if (!match) notFound();

  // Finished or archived tournaments are read-only: no scheduling, recording
  // uploads or civ/map draft generation.
  const tournament = await getTournament(seriesSlug, urlKey);
  const isReadOnly = isTournamentReadOnly(tournament);

  const isAdmin = session?.user?.id
    ? await usersRepository.isUserAdmin(session.user.id)
    : false;

  const canMarkStream = Boolean(session?.user?.id);

  const streams = match.TournamentMatchStream;

  const ownStreamUrl = session?.user?.id
    ? await usersRepository.getUserStreamUrl(session.user.id)
    : null;

  const myStreams = session?.user?.id
    ? streams.filter((stream) => stream.streamerId === session.user.id)
    : [];

  const participants = match.TournamentMatchParticipant;

  const getSlotName = (slot: (typeof participants)[number]): string => {
    if (slot.participant)
      return slot.participant.nickname ?? slot.participant.user?.name ?? "?";
    if (slot.team) return slot.team.name;
    return "?";
  };

  // TODO Update/replace this to accept teams, not just 2 players. This will be needed for team tournaments.
  const p1 = participants[0];
  const p2 = participants[1];

  const player1Name = p1 ? getSlotName(p1) : "TBD";
  const player2Name = p2 ? getSlotName(p2) : "TBD";
  const player1Number = p1?.participant?.user?.playerNumber;
  const player2Number = p2?.participant?.user?.playerNumber;

  const p1CompanionUrl = p1?.participant?.user?.aoe2companionUrl;
  const p2CompanionUrl = p2?.participant?.user?.aoe2companionUrl;

  const p1ProfileId = getPlayerProfileIdFromCompanionUrl(p1CompanionUrl ?? "");
  const p2ProfileId = getPlayerProfileIdFromCompanionUrl(p2CompanionUrl ?? "");

  const groupName = match.group?.name ?? "-";

  const matchMode =
    match.TournamentMatchMode ??
    match.group?.matchMode ??
    match.group?.tournament.matchMode ??
    null;
  const mode = matchMode?.mode ?? "BEST_OF";
  const gameCount = matchMode?.gameCount ?? match.bestOf ?? 5;

  // Human-readable match mode ("Best of 3", "Play All (5 games)"). Only shown
  // when a mode is configured, so we never display a misleading fallback.
  const matchModeLabel = matchMode
    ? formatMatchModeName(matchMode.mode, matchMode.gameCount, (key, params) =>
        tGlobal(key, params),
      )
    : null;

  const isApproved = match.status === "ADMIN_APPROVED";

  const statusLabels = {
    PENDING: t("status.pending"),
    SCHEDULED: t("status.scheduled"),
    COMPLETED: t("status.completed"),
    ADMIN_APPROVED: t("status.admin_approved"),
  } satisfies Record<typeof match.status, string>;

  // The match can only be approved once it is completed (COMPLETED) or already
  // approved (ADMIN_APPROVED, so the approval can be revoked).
  const canApprove =
    match.status === "COMPLETED" || match.status === "ADMIN_APPROVED";

  // Whether the signed-in user is one of the players in this match.
  const isParticipant = session?.user?.id
    ? participants.some(
        (slot) => slot.participant?.user?.id === session.user.id,
      )
    : false;

  // Only admins or participants may schedule, and only while the match is
  // upcoming and the tournament is still editable.
  const isUpcoming = match.status === "PENDING" || match.status === "SCHEDULED";

  const canSchedule = isUpcoming && !isReadOnly && (isAdmin || isParticipant);

  // Whether the signed-in user may manage the match's mutable data (recordings,
  // drafts, streams). Read-only tournaments never allow this.
  const canManageMatch = !isReadOnly && (isAdmin || isParticipant);

  const player1Score = p1?.wonScore ?? 0;
  const player2Score = p2?.wonScore ?? 0;

  const hasRecordings = match.Game.some(
    (game) => game.recordingKeys.length > 0 || game.recUrl !== null,
  );

  // Per-game recording info.
  const gamesWithRecordings = match.Game.flatMap((game) => {
    if (game.gameNumber === null) return [];

    const fileCount =
      game.recordingKeys.length > 0
        ? game.recordingKeys.length
        : game.recUrl
          ? 1
          : 0;

    return fileCount > 0 ? [{ gameNumber: game.gameNumber, fileCount }] : [];
  });

  const hasResults =
    player1Score > 0 ||
    player2Score > 0 ||
    match.Game.some((game) =>
      game.participants.some((participant) => participant.isWinner),
    );

  const gameRows: MatchGameRow[] = Array.from(
    { length: gameCount },
    (_, index) => {
      const game = match.Game[index];
      const gamePlayer1 = game?.participants.find(
        (participant) => participant.matchParticipantId === p1?.id,
      );
      const gamePlayer2 = game?.participants.find(
        (participant) => participant.matchParticipantId === p2?.id,
      );

      return {
        player1Civ: gamePlayer1?.civ?.name ?? null,
        player2Civ: gamePlayer2?.civ?.name ?? null,
        map: game?.map?.name ?? null,
        player1Won: gamePlayer1?.isWinner ?? false,
        player2Won: gamePlayer2?.isWinner ?? false,
      };
    },
  );

  return (
    <MatchSpoilerProvider isApproved={isApproved}>
      <div>
        {isReadOnly && (
          <p className="border-medieval-wood-border text-medieval-gold-muted mb-4 rounded-lg border bg-black/20 px-4 py-2 text-sm">
            {tGlobal("tournament.read_only_notice")}
          </p>
        )}

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_15rem]">
          <div className="flex flex-col gap-6">
            <MatchScoreboard
              player1Name={player1Name}
              player2Name={player2Name}
              player1Number={player1Number}
              player2Number={player2Number}
              player1Score={player1Score}
              player2Score={player2Score}
            />

            <MatchGamesTable rows={gameRows} />
          </div>

          <aside
            className="border-medieval-wood-border h-fit space-y-5 rounded-xl border p-4"
            style={{ backgroundColor: "rgba(0, 0, 0, 0.18)" }}
          >
            <div className="space-y-3 text-sm">
              <div>
                <div className="text-medieval-gold-muted">
                  {t("status.label")}
                </div>
                <div className="font-medium">{statusLabels[match.status]}</div>
              </div>
              <div>
                <div className="text-medieval-gold-muted">{t("date")}</div>
                <div className="font-medium">
                  <MatchDateLabel date={match.matchDate} />
                </div>
              </div>
              <div>
                <div className="text-medieval-gold-muted">{t("group")}</div>
                <div className="font-medium">{groupName}</div>
              </div>
              {matchModeLabel && (
                <div>
                  <div className="text-medieval-gold-muted">
                    {t("match_mode.label")}
                  </div>
                  <div className="font-medium">{matchModeLabel}</div>
                </div>
              )}
              {streams.length > 0 && (
                <div>
                  <div className="text-medieval-gold-muted">
                    {t("stream.label")}
                  </div>
                  <div className="space-y-1">
                    {streams.map((stream) => {
                      const streamerName =
                        stream.streamer.name ?? t("stream.unknown_streamer");
                      const streamUrl = toAbsoluteUrl(
                        stream.streamer.streamUrl,
                      );
                      const vodUrl = toAbsoluteUrl(stream.vodUrl);
                      const streamMeta = STREAM_TYPE_META[stream.streamType];
                      const StreamIcon = streamMeta.icon;
                      const isVod = stream.streamType === "VOD";
                      const isPov = stream.streamType === "POV";
                      const isLiveStream =
                        !isVod &&
                        (stream.scheduledStreamLive ||
                          isSameMinute(
                            stream.scheduledStartTime,
                            match.matchDate,
                          ));
                      const canRemoveStream =
                        !isReadOnly &&
                        (isAdmin || stream.streamerId === session?.user?.id);

                      return (
                        <div
                          key={stream.id}
                          className="space-y-0.5"
                        >
                          <div className="flex items-center gap-2 font-medium">
                            <span
                              title={t(streamMeta.labelKey)}
                              aria-label={t(streamMeta.labelKey)}
                              className="flex shrink-0 items-center justify-center"
                            >
                              <StreamIcon
                                className={`size-4 ${streamMeta.className}`}
                                aria-hidden
                              />
                            </span>
                            {!isVod &&
                              (streamUrl ? (
                                <a
                                  href={streamUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-medieval-gold hover:underline"
                                >
                                  {streamerName}
                                </a>
                              ) : (
                                <span>{streamerName}</span>
                              ))}
                            {vodUrl ? (
                              <a
                                href={vodUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={
                                  isVod
                                    ? "text-medieval-gold hover:underline"
                                    : "text-medieval-gold-muted text-xs underline-offset-2 hover:underline"
                                }
                              >
                                {t("stream.vod_link")}
                              </a>
                            ) : (
                              isVod && <span>{t("stream.vod_link")}</span>
                            )}
                            {canRemoveStream && (
                              <MatchStreamRemoveButton streamId={stream.id} />
                            )}
                          </div>
                          {!isVod &&
                            !isPov &&
                            (isLiveStream ||
                              stream.scheduledStartTime !== null) && (
                              <div className="text-medieval-gold-muted ml-6 text-xs">
                                {isLiveStream ? (
                                  <span>
                                    {t("stream.live_match_indicator")}
                                  </span>
                                ) : (
                                  stream.scheduledStartTime && (
                                    <MatchDateLabel
                                      date={stream.scheduledStartTime}
                                    />
                                  )
                                )}
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <MatchSpoilerToggle hasResults={hasResults} />

            {canSchedule && (
              <div className="border-medieval-wood-border border-t pt-4">
                <MatchSchedulePanel
                  matchId={match.id}
                  matchDate={match.matchDate}
                  player1Name={player1Name}
                  player2Name={player2Name}
                  groupName={match.group?.name ?? null}
                />
              </div>
            )}

            <MatchRecordingsPanel
              player1Data={{
                profileId: p1ProfileId,
                name: player1Name,
              }}
              player2Data={{
                profileId: p2ProfileId,
                name: player2Name,
              }}
              matchNumber={match.matchNumber}
              tournamentName={urlKey}
              matchId={match.id}
              player1MatchParticipantId={p1?.id ?? ""}
              player2MatchParticipantId={p2?.id ?? ""}
              gameCount={gameCount}
              mode={mode}
              isAdmin={isAdmin}
              hasRecordings={hasRecordings}
              isApproved={isApproved}
              canManageRecordings={canManageMatch}
              gamesWithRecordings={gamesWithRecordings}
            />

            <MatchDraftsPanel
              matchId={match.id}
              civDraftKey={match.civDraftKey}
              mapDraftKey={match.mapDraftKey}
              hasCivPreset={
                parsePresetKey(match.group?.civDraftPresetUrl) !== null
              }
              hasMapPreset={
                parsePresetKey(match.group?.mapDraftPresetUrl) !== null
              }
              canManage={canManageMatch}
            />

            {canMarkStream && !isReadOnly && (
              <MatchStreamPanel
                matchId={match.id}
                matchDate={match.matchDate}
                hasStreamUrl={Boolean(ownStreamUrl)}
                isParticipant={isParticipant}
                myEntries={myStreams.map((stream) => ({
                  id: stream.id,
                  streamType: stream.streamType,
                  scheduledStartTime: stream.scheduledStartTime,
                  vodUrl: stream.vodUrl,
                }))}
              />
            )}

            {isAdmin && canApprove && !isReadOnly && (
              <MatchApprovalPanel
                matchId={match.id}
                isApproved={isApproved}
              />
            )}
          </aside>
        </div>
      </div>
    </MatchSpoilerProvider>
  );
}
