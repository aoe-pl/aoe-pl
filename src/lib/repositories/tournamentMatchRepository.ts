import { syncBracketAdvancement } from "@/lib/repositories/tournamentBracketRepository";
import {
  collectExistingPairKeys,
  filterCreatablePairs,
  generateAllPairs,
  type ParticipantPair,
} from "@/lib/tournaments/group-match-pairs";
import { createAoe2RecsService } from "@/lib/storage";
import { db } from "@/server/db";
import type { MatchStatus, Prisma, StreamType } from "@prisma/client";

const upcomingMatchesInclude = {
  TournamentMatchParticipant: {
    include: {
      participant: {
        include: {
          user: true,
          team: true,
        },
      },
      team: {
        include: {
          TournamentParticipant: {
            include: {
              user: true,
            },
          },
        },
      },
    },
  },
  group: {
    include: {
      matchMode: true,
      tournament: {
        include: {
          matchMode: true,
          tournamentSeries: true,
        },
      },
    },
  },
  TournamentMatchMode: true,
} satisfies Prisma.TournamentMatchInclude;

export type UpcomingMatch = Prisma.TournamentMatchGetPayload<{
  include: typeof upcomingMatchesInclude;
}>;

/** Streams attached to a match, including the public streamer info. */
export const matchStreamsInclude = {
  streamer: {
    select: { id: true, name: true, playerNumber: true, streamUrl: true },
  },
} satisfies Prisma.TournamentMatchStreamInclude;

export type TournamentMatchCreateData = {
  groupId?: string;
  matchDate?: Date;
  civDraftKey?: string;
  mapDraftKey?: string;
  status?: MatchStatus;
  comment?: string;
  adminComment?: string;
  isManualMatch?: boolean;
  participantIds?: string[];
  teamIds?: string[];
  participantScores?: {
    participantId: string;
    wonScore: number;
    lostScore: number;
    isWinner: boolean;
  }[];
  teamScores?: {
    teamId: string;
    wonScore: number;
    lostScore: number;
    isWinner: boolean;
  }[];
};

export type TournamentMatchUpdateData = Partial<TournamentMatchCreateData>;

export type GameData = {
  gameId?: string;
  mapId: string;
  recUrl?: string;
  tempFileKey?: string; // Temporary file key from upload endpoint
  participants: {
    matchParticipantId: string;
    civId?: string;
    isWinner: boolean;
  }[];
};

/**
 * Loads the group roster and the pairs that already have a match in a form
 * suitable for filtering new pairs.
 */
async function getGroupMatchPairContext(groupId: string) {
  const group = await db.tournamentGroup.findUnique({
    where: { id: groupId },
    select: {
      TournamentGroupParticipant: {
        select: { tournamentParticipantId: true },
      },
      matches: {
        select: {
          TournamentMatchParticipant: {
            select: { participantId: true },
          },
        },
      },
    },
  });

  if (!group) {
    throw new Error("Tournament group not found");
  }

  return {
    memberIds: group.TournamentGroupParticipant.map(
      (p) => p.tournamentParticipantId,
    ),
    existingPairKeys: collectExistingPairKeys(
      group.matches.map((match) => ({
        participantIds: match.TournamentMatchParticipant.map(
          (participant) => participant.participantId,
        ),
      })),
    ),
  };
}

function createPendingMatches(groupId: string, pairs: ParticipantPair[]) {
  return db.$transaction(
    pairs.map((pair) =>
      db.tournamentMatch.create({
        data: {
          groupId,
          status: "PENDING",
          isManualMatch: true,
          civDraftKey: "",
          mapDraftKey: "",
          TournamentMatchParticipant: {
            create: [
              { participantId: pair.participant1Id, isWinner: false },
              { participantId: pair.participant2Id, isWinner: false },
            ],
          },
        },
      }),
    ),
  );
}

export const tournamentMatchRepository = {
  async getUpcomingMatches(): Promise<UpcomingMatch[]> {
    const now = new Date();
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59);

    // Get all matches today
    const todayMatches = await db.tournamentMatch.findMany({
      where: {
        matchDate: {
          gte: now,
          lte: endOfToday,
        },
        status: {
          in: ["PENDING", "SCHEDULED"],
        },
        group: {
          tournament: {
            status: "ACTIVE",
            isVisible: true,
          },
        },
      },
      include: upcomingMatchesInclude,
      orderBy: { matchDate: "asc" },
    });

    // Get future matches (up to 5 minus today's count)
    const futureMatchesLimit = Math.max(0, 5 - todayMatches.length);

    if (futureMatchesLimit === 0) {
      return todayMatches;
    }

    const futureMatches = await db.tournamentMatch.findMany({
      where: {
        matchDate: {
          gt: endOfToday,
        },
        status: {
          in: ["PENDING", "SCHEDULED"],
        },
        group: {
          tournament: {
            status: "ACTIVE",
            isVisible: true,
          },
        },
      },
      include: upcomingMatchesInclude,
      orderBy: { matchDate: "asc" },
      take: futureMatchesLimit,
    });

    return todayMatches.concat(futureMatches);
  },

  async getMatchParticipants(id: string) {
    return db.tournamentMatchParticipant.findMany({
      where: { matchId: id },
      include: {
        participant: {
          include: {
            user: true,
            team: true,
          },
        },
        team: {
          include: {
            TournamentParticipant: {
              include: {
                user: true,
              },
            },
          },
        },
      },
    });
  },

  async getTournamentMatchById(id: string) {
    return db.tournamentMatch.findUnique({
      where: { id },
      include: {
        TournamentMatchParticipant: {
          include: {
            participant: {
              include: {
                user: true,
                team: true,
              },
            },
            team: {
              include: {
                TournamentParticipant: {
                  include: {
                    user: true,
                  },
                },
              },
            },
            gameParticipants: true,
          },
        },
        Game: {
          include: {
            map: true,
            participants: {
              include: {
                civ: true,
                matchParticipant: true,
              },
            },
          },
        },
        group: {
          include: {
            tournament: true,
          },
        },
        TournamentMatchMode: true,
      },
    });
  },

  async getTournamentMatchByNumber(matchNumber: number) {
    return db.tournamentMatch.findUnique({
      where: { matchNumber: matchNumber },
      include: {
        TournamentMatchParticipant: {
          include: {
            participant: {
              include: {
                user: true,
                team: true,
              },
            },
            team: {
              include: {
                TournamentParticipant: {
                  include: {
                    user: true,
                  },
                },
              },
            },
            gameParticipants: true,
          },
        },
        Game: {
          include: {
            map: true,
            participants: {
              include: {
                civ: true,
                matchParticipant: true,
              },
            },
          },
          orderBy: { gameNumber: "asc" },
        },
        group: {
          include: {
            matchMode: true,
            tournament: {
              include: {
                matchMode: true,
              },
            },
          },
        },
        TournamentMatchMode: true,
        TournamentMatchStream: { include: matchStreamsInclude },
      },
    });
  },

  /**
   * Groups plus their matches.
   */
  async getMatchesByGroupIds(groupIds: string[]) {
    if (groupIds.length === 0) return [];

    return db.tournamentMatch.findMany({
      where: { groupId: { in: groupIds } },
      include: {
        TournamentMatchParticipant: {
          select: {
            participantId: true,
            teamId: true,
            isWinner: true,
            wonScore: true,
            lostScore: true,
            participant: {
              select: { nickname: true, user: { select: { name: true } } },
            },
            team: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });
  },

  async getMatchesByGroupId(groupId: string) {
    return db.tournamentMatch.findMany({
      where: { groupId },
      include: {
        TournamentMatchParticipant: {
          include: {
            participant: {
              include: {
                user: true,
                team: true,
              },
            },
            team: {
              include: {
                TournamentParticipant: {
                  include: {
                    user: true,
                  },
                },
              },
            },
            gameParticipants: true,
          },
        },
        Game: {
          include: {
            map: true,
            participants: {
              include: {
                civ: true,
                matchParticipant: true,
              },
            },
          },
        },
        TournamentMatchMode: true,
      },
      orderBy: { createdAt: "asc" },
    });
  },

  async createTournamentMatch(data: TournamentMatchCreateData) {
    // Create participant data with scores and winners
    const participantData =
      data.participantIds?.map((id) => {
        const scoreData = data.participantScores?.find(
          (s) => s.participantId === id,
        );
        return {
          participantId: id,
          isWinner: scoreData?.isWinner ?? false,
          wonScore: scoreData?.wonScore ?? 0,
          lostScore: scoreData?.lostScore ?? 0,
        };
      }) ?? [];

    const teamData =
      data.teamIds?.map((id) => {
        const scoreData = data.teamScores?.find((s) => s.teamId === id);
        return {
          teamId: id,
          isWinner: scoreData?.isWinner ?? false,
          wonScore: scoreData?.wonScore ?? 0,
          lostScore: scoreData?.lostScore ?? 0,
        };
      }) ?? [];

    return db.tournamentMatch.create({
      data: {
        groupId: data.groupId,
        matchDate: data.matchDate,
        civDraftKey: data.civDraftKey ?? "",
        mapDraftKey: data.mapDraftKey ?? "",
        status: data.status ?? "PENDING",
        comment: data.comment,
        adminComment: data.adminComment,
        isManualMatch: data.isManualMatch ?? false,
        TournamentMatchParticipant: {
          create: [...participantData, ...teamData],
        },
      },
      include: {
        TournamentMatchParticipant: {
          include: {
            participant: {
              include: {
                user: true,
                team: true,
              },
            },
            team: true,
          },
        },
      },
    });
  },

  /**
   * Creates every missing match for a full round-robin schedule: all unique
   * pairs of current group members, excluding pairs that already have a match.
   */
  async createRoundRobinMatchesForGroup(groupId: string) {
    const { memberIds, existingPairKeys } =
      await getGroupMatchPairContext(groupId);

    const pairsToCreate = filterCreatablePairs(
      generateAllPairs(memberIds),
      memberIds,
      existingPairKeys,
    );

    if (pairsToCreate.length === 0) {
      return { created: 0 };
    }

    await createPendingMatches(groupId, pairsToCreate);

    return { created: pairsToCreate.length };
  },

  async updateTournamentMatch(id: string, data: TournamentMatchUpdateData) {
    const updateData: {
      matchDate?: Date;
      civDraftKey?: string;
      mapDraftKey?: string;
      status?: MatchStatus;
      comment?: string;
      adminComment?: string;
    } = {
      matchDate: data.matchDate,
      civDraftKey: data.civDraftKey,
      mapDraftKey: data.mapDraftKey,
      status: data.status,
      comment: data.comment,
      adminComment: data.adminComment,
    };

    // Remove undefined values
    Object.keys(updateData).forEach((key) => {
      const typedKey = key as keyof typeof updateData;
      if (updateData[typedKey] === undefined) {
        delete updateData[typedKey];
      }
    });

    return db.$transaction(async (tx) => {
      const beforeParticipants = await tx.tournamentMatchParticipant.findMany({
        where: { matchId: id },
      });
      const hadWinnerBefore = beforeParticipants.some((p) => p.isWinner);

      // Update match data
      const updatedMatch = await tx.tournamentMatch.update({
        where: { id },
        data: updateData,
        include: {
          TournamentMatchParticipant: {
            include: {
              participant: {
                include: {
                  user: true,
                  team: true,
                },
              },
              team: true,
            },
          },
        },
      });

      // Update participant scores if provided
      if (data.participantScores) {
        for (const scoreData of data.participantScores) {
          await tx.tournamentMatchParticipant.updateMany({
            where: {
              matchId: id,
              participantId: scoreData.participantId,
            },
            data: {
              wonScore: scoreData.wonScore,
              lostScore: scoreData.lostScore,
              isWinner: scoreData.isWinner,
            },
          });
        }
      }

      // Update team scores if provided
      if (data.teamScores) {
        for (const scoreData of data.teamScores) {
          await tx.tournamentMatchParticipant.updateMany({
            where: {
              matchId: id,
              teamId: scoreData.teamId,
            },
            data: {
              wonScore: scoreData.wonScore,
              lostScore: scoreData.lostScore,
              isWinner: scoreData.isWinner,
            },
          });
        }
      }

      await syncBracketAdvancement(tx, id, { hadWinnerBefore });

      return updatedMatch;
    });
  },

  /**
   * Marks a match as admin-approved, or revokes the approval.
   */
  async setMatchApproval(id: string, approved: boolean) {
    return db.tournamentMatch.update({
      where: { id },
      data: { status: approved ? "ADMIN_APPROVED" : "COMPLETED" },
    });
  },

  /**
   * Marks (or re-marks) a match as going to be streamed by the given streamer.
   * A streamer can only have a single stream entry per match.
   */
  async markMatchAsStreamed(
    matchId: string,
    streamerId: string,
    scheduledStartTime: Date | null,
    streamType: StreamType,
    scheduledStreamLive: boolean,
    vodUrl: string | null,
  ) {
    return db.tournamentMatchStream.upsert({
      where: {
        tournamentMatchId_streamerId_streamType: {
          tournamentMatchId: matchId,
          streamerId,
          streamType,
        },
      },
      create: {
        tournamentMatchId: matchId,
        streamerId,
        status: "SCHEDULED",
        scheduledStartTime,
        scheduledStreamLive,
        streamType,
        vodUrl,
      },
      update: {
        status: "SCHEDULED",
        scheduledStartTime,
        scheduledStreamLive,
        vodUrl,
      },
      include: matchStreamsInclude,
    });
  },

  /** Keeps live POV/cast stream times aligned with a rescheduled match. */
  async syncLiveStreamsToMatchDate(matchId: string, matchDate: Date | null) {
    return db.tournamentMatchStream.updateMany({
      where: {
        tournamentMatchId: matchId,
        streamType: { in: ["POV", "COMMENTARY"] },
      },
      data: { scheduledStartTime: matchDate },
    });
  },

  /** Removes a single stream/VOD entry by id. */
  async removeMatchStream(streamId: string) {
    return db.tournamentMatchStream.deleteMany({
      where: { id: streamId },
    });
  },

  /**
   * Attaches a participant (or team) to an existing match - used to fill
   * empty or single-entrant (bye) slots in a bracket. No advancement is
   * triggered; that happens when the admin later records a winner.
   */
  async addMatchParticipant(
    matchId: string,
    input: { participantId?: string | null; teamId?: string | null },
  ) {
    return db.$transaction(async (tx) => {
      if (input.participantId) {
        await tx.tournamentMatchParticipant.upsert({
          where: {
            matchId_participantId: {
              matchId,
              participantId: input.participantId,
            },
          },
          create: {
            matchId,
            participantId: input.participantId,
            isWinner: false,
          },
          update: {},
        });
      } else if (input.teamId) {
        await tx.tournamentMatchParticipant.upsert({
          where: {
            matchId_teamId: { matchId, teamId: input.teamId },
          },
          create: { matchId, teamId: input.teamId, isWinner: false },
          update: {},
        });
      }

      return tx.tournamentMatch.findUnique({ where: { id: matchId } });
    });
  },

  /**
   * Detaches a participant (or team) from an existing match. Used to clear
   * a bracket slot. No advancement is triggered.
   */
  async removeMatchParticipant(
    matchId: string,
    input: { participantId?: string | null; teamId?: string | null },
  ) {
    return db.$transaction(async (tx) => {
      if (input.participantId) {
        await tx.tournamentMatchParticipant.deleteMany({
          where: { matchId, participantId: input.participantId },
        });
      } else if (input.teamId) {
        await tx.tournamentMatchParticipant.deleteMany({
          where: { matchId, teamId: input.teamId },
        });
      }

      return tx.tournamentMatch.findUnique({ where: { id: matchId } });
    });
  },

  /**
   * All participants/teams currently placed in any bracket match of the
   * tournament - used to offer only un-allocated players when filling a
   * bracket slot.
   */
  async getBracketAllocatedParticipants(tournamentId: string) {
    const matches = await db.tournamentMatch.findMany({
      where: {
        bracketNodes: {
          some: { bracket: { tournamentId } },
        },
      },
      select: {
        TournamentMatchParticipant: {
          select: { participantId: true, teamId: true },
        },
      },
    });

    const participantIds = new Set<string>();
    const teamIds = new Set<string>();
    for (const match of matches) {
      for (const p of match.TournamentMatchParticipant) {
        if (p.participantId) participantIds.add(p.participantId);
        if (p.teamId) teamIds.add(p.teamId);
      }
    }

    return {
      participantIds: [...participantIds],
      teamIds: [...teamIds],
    };
  },

  async updateMatchParticipant(
    matchId: string,
    participantId: string,
    data: {
      isWinner?: boolean;
      wonScore?: number;
      lostScore?: number;
    },
  ) {
    return db.$transaction(async (tx) => {
      const before = await tx.tournamentMatchParticipant.findMany({
        where: { matchId },
      });
      const hadWinnerBefore = before.some((p) => p.isWinner);

      const updated = await tx.tournamentMatchParticipant.update({
        where: {
          matchId_participantId: {
            matchId,
            participantId,
          },
        },
        data,
      });

      await syncBracketAdvancement(tx, matchId, { hadWinnerBefore });

      return updated;
    });
  },

  async updateMatchParticipantByTeam(
    matchId: string,
    teamId: string,
    data: {
      isWinner?: boolean;
      wonScore?: number;
      lostScore?: number;
    },
  ) {
    return db.$transaction(async (tx) => {
      const before = await tx.tournamentMatchParticipant.findMany({
        where: { matchId },
      });
      const hadWinnerBefore = before.some((p) => p.isWinner);

      const updated = await tx.tournamentMatchParticipant.update({
        where: {
          matchId_teamId: {
            matchId,
            teamId,
          },
        },
        data,
      });

      await syncBracketAdvancement(tx, matchId, { hadWinnerBefore });

      return updated;
    });
  },

  async deleteTournamentMatch(id: string) {
    return db.tournamentMatch.delete({ where: { id } });
  },

  async manageGames(
    matchId: string,
    games: GameData[],
    applyScore: boolean,
    filesToRemove?: string[],
  ) {
    const s3Service = createAoe2RecsService();
    const tempFilesToCleanup: string[] = [];
    const movedFiles: { from: string; to: string }[] = [];

    // Delete specific files marked for removal
    if (filesToRemove && filesToRemove.length > 0) {
      console.log("Deleting specific replay files:", filesToRemove);
      for (const fileKey of filesToRemove) {
        try {
          await s3Service.delete(fileKey);
          console.log("Deleted replay file:", fileKey);
        } catch (error) {
          console.warn("Failed to delete replay file:", fileKey, error);
        }
      }
    }

    try {
      await db.$transaction(async (tx) => {
        const matchParticipants = await tx.tournamentMatchParticipant.findMany({
          where: { matchId },
          include: {
            participant: {
              include: {
                user: true,
              },
            },
            team: {
              include: {
                TournamentParticipant: {
                  include: {
                    user: true,
                  },
                },
              },
            },
          },
        });

        console.log("Found match participants:", matchParticipants.length);

        if (matchParticipants.length === 0) {
          console.log("No match participants found, returning early");
          return;
        }

        const hadWinnerBefore = matchParticipants.some((p) => p.isWinner);

        // Delete existing games
        await tx.game.deleteMany({
          where: { matchId },
        });

        // Process each game data
        for (let gameIndex = 0; gameIndex < games.length; gameIndex++) {
          const gameData = games[gameIndex];
          if (!gameData) continue;

          console.log("Processing game:", gameData);

          let recUrl: string | undefined = gameData.recUrl;

          // Handle temp file if provided
          if (gameData.tempFileKey) {
            // Create permanent key with game number and timestamp
            const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
            const gameNumber = gameIndex + 1;
            const originalExtension =
              gameData.tempFileKey.split(".").pop() ?? "mgz";
            const fileName = `game_${gameNumber}_${timestamp}.${originalExtension}`;
            const permanentKey = `tournaments/${matchId}/games/${fileName}`;

            // Move file from temp to permanent location
            await s3Service.copy(gameData.tempFileKey, permanentKey);
            movedFiles.push({ from: gameData.tempFileKey, to: permanentKey });
            tempFilesToCleanup.push(gameData.tempFileKey);
            recUrl = permanentKey;

            console.log("Moved replay file from temp to permanent:", {
              from: gameData.tempFileKey,
              to: permanentKey,
            });
          }

          // Create new game
          const game = await tx.game.create({
            data: {
              matchId,
              mapId: gameData.mapId,
              recUrl,
            },
          });
          console.log("Created new game:", game.id);

          // Create game participants
          for (const participantData of gameData.participants) {
            console.log("Creating participant:", participantData);
            await tx.gameParticipant.create({
              data: {
                gameId: game.id,
                matchParticipantId: participantData.matchParticipantId,
                civId: participantData.civId,
                isWinner: participantData.isWinner,
              },
            });
          }
        }

        if (applyScore) {
          // Calculate scores based on game wins
          const participantWins = new Map<string, number>();
          const participantLosses = new Map<string, number>();
          matchParticipants.forEach((p) => {
            participantWins.set(p.id, 0);
            participantLosses.set(p.id, 0);
          });

          for (const gameData of games) {
            for (const participant of gameData.participants) {
              if (participant.matchParticipantId) {
                if (participant.isWinner) {
                  const currentWins =
                    participantWins.get(participant.matchParticipantId) ?? 0;
                  participantWins.set(
                    participant.matchParticipantId,
                    currentWins + 1,
                  );
                } else {
                  const currentLosses =
                    participantLosses.get(participant.matchParticipantId) ?? 0;
                  participantLosses.set(
                    participant.matchParticipantId,
                    currentLosses + 1,
                  );
                }
              }
            }
          }

          // Update match participant scores
          const scoreUpdatePromises = matchParticipants.map(async (p) => {
            const wonScore = participantWins.get(p.id) ?? 0;
            const lostScore = participantLosses.get(p.id) ?? 0;

            // Find the highest won score among all participants
            const maxWonScore = Math.max(
              ...Array.from(participantWins.values()),
            );

            // Set as winner if this participant has the highest won score (supports multiple winners)
            const isWinner = wonScore === maxWonScore && maxWonScore > 0;

            return tx.tournamentMatchParticipant.update({
              where: { id: p.id },
              data: { wonScore, lostScore, isWinner },
            });
          });

          await Promise.all(scoreUpdatePromises);

          await tx.tournamentMatch.update({
            where: { id: matchId },
            data: { status: "ADMIN_APPROVED" },
          });

          await syncBracketAdvancement(tx, matchId, { hadWinnerBefore });
        }
      });

      // Clean up temp files after successful transaction
      for (const tempKey of tempFilesToCleanup) {
        try {
          await s3Service.delete(tempKey);
          console.log("Cleaned up temp file:", tempKey);
        } catch (error) {
          console.warn("Failed to cleanup temp file:", tempKey, error);
        }
      }

      return this.getTournamentMatchById(matchId);
    } catch (error) {
      console.error("Transaction failed, rolling back file moves:", error);

      // Rollback: delete any files that were moved to permanent locations
      for (const move of movedFiles) {
        try {
          await s3Service.delete(move.to);
          console.log("Rolled back moved file:", move.to);
        } catch (rollbackError) {
          console.warn("Failed to rollback file:", move.to, rollbackError);
        }
      }

      throw error;
    }
  },

  async getMatchesByTournamentId(tournamentId: string) {
    return db.tournamentMatch.findMany({
      where: {
        OR: [
          { group: { tournamentId } },
          { bracketNodes: { some: { bracket: { tournamentId } } } },
        ],
      },
      include: {
        group: true,
        TournamentMatchParticipant: {
          include: {
            participant: {
              include: { user: true },
            },
            team: true,
          },
        },
        TournamentMatchStream: { include: matchStreamsInclude },
      },
      orderBy: { matchDate: "asc" },
    });
  },

  async getCalendarMatches(tournamentId: string) {
    return db.tournamentMatch.findMany({
      where: {
        group: {
          tournamentId,
        },
      },
      include: {
        group: true,
        TournamentMatchParticipant: {
          include: {
            participant: true,
            team: true,
          },
        },
        TournamentMatchStream: { include: matchStreamsInclude },
      },
      orderBy: { matchDate: "asc" },
    });
  },

  /**
   * Upcoming (pending or scheduled) matches for a user's tournament
   * participations, covering both individual and team-based entries.
   */
  async getUpcomingMatchesForUser(
    participantIds: string[],
    teamIds: string[] = [],
  ) {
    const ownershipFilters: Prisma.TournamentMatchParticipantWhereInput[] = [];
    if (participantIds.length > 0) {
      ownershipFilters.push({ participantId: { in: participantIds } });
    }
    if (teamIds.length > 0) {
      ownershipFilters.push({ teamId: { in: teamIds } });
    }
    if (ownershipFilters.length === 0) {
      return [];
    }

    return db.tournamentMatch.findMany({
      where: {
        status: { in: ["PENDING", "SCHEDULED"] },
        TournamentMatchParticipant: { some: { OR: ownershipFilters } },
        // A match belongs to a tournament either via its group (group stage) or
        // via a bracket node (playoffs). Skip matches whose tournament already
        // finished - they are not "upcoming" anymore.
        OR: [
          { group: { tournament: { status: { not: "FINISHED" } } } },
          {
            bracketNodes: {
              some: {
                bracket: { tournament: { status: { not: "FINISHED" } } },
              },
            },
          },
        ],
      },
      select: {
        id: true,
        matchNumber: true,
        matchDate: true,
        status: true,
        bestOf: true,
        group: {
          select: {
            id: true,
            name: true,
            color: true,
            tournament: {
              select: {
                name: true,
                urlKey: true,
                tournamentSeries: { select: { name: true } },
              },
            },
          },
        },
        bracketNodes: {
          select: {
            bracket: {
              select: {
                name: true,
                tournament: {
                  select: {
                    name: true,
                    urlKey: true,
                    tournamentSeries: { select: { name: true } },
                  },
                },
              },
            },
          },
          take: 1,
        },
        TournamentMatchParticipant: {
          select: {
            participantId: true,
            teamId: true,
            isWinner: true,
            participant: {
              select: {
                id: true,
                nickname: true,
              },
            },
            team: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: [{ matchDate: "asc" }],
    });
  },
};
