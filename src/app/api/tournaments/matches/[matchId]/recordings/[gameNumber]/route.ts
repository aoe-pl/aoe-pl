import { tournamentGameRepository } from "@/lib/repositories/tournamentGameRepository";
import { createAoe2RecsService } from "@/lib/storage";
import { sanitizeFileName } from "@/lib/storage/paths";
import { auth } from "@/server/auth";
import JSZip from "jszip";
import { type NextRequest, NextResponse } from "next/server";

/** Build the download name for one recording file of a game. */
function buildRecordingFileName(
  playerBaseName: string,
  gameNumber: number,
  key: string,
  fileIndex: number,
): string {
  const extension = key.split(".").pop() ?? "aoe2record";
  const suffix = fileIndex > 0 ? `_${fileIndex + 1}` : "";

  return `${sanitizeFileName(
    `${playerBaseName}_game_${gameNumber}${suffix}`,
  )}.${extension}`;
}

/**
 * Download a game's recording(s).
 *
 * A restored game is stored as several files. Pass `file=all` to get every
 * file as a single zip archive (browsers block scripted multi-file downloads),
 * or `file=<index>` (default 0) to get one file.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ matchId: string; gameNumber: string }> },
) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { matchId, gameNumber: gameNumberParam } = await params;
    const gameNumber = Number(gameNumberParam);

    if (!Number.isInteger(gameNumber) || gameNumber < 1) {
      return NextResponse.json(
        { error: "Invalid game number" },
        { status: 400 },
      );
    }

    const fileParam = request.nextUrl.searchParams.get("file") ?? "0";
    const wantsArchive = fileParam === "all";
    const fileIndex = wantsArchive ? 0 : Number(fileParam);

    if (!wantsArchive && (!Number.isInteger(fileIndex) || fileIndex < 0)) {
      return NextResponse.json(
        { error: "Invalid file index" },
        { status: 400 },
      );
    }

    const info = await tournamentGameRepository.getMatchRecordingsInfo(matchId);

    if (!info) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }

    const keys =
      await tournamentGameRepository.getMatchRecordingKeysByGameNumber(
        matchId,
        gameNumber,
      );

    if (keys.length === 0) {
      return NextResponse.json(
        { error: "No recording for this game" },
        { status: 404 },
      );
    }

    const s3Service = createAoe2RecsService();

    if (wantsArchive) {
      const zip = new JSZip();

      for (const [index, key] of keys.entries()) {
        const fileBuffer = await s3Service.download(key);
        zip.file(
          buildRecordingFileName(info.playerBaseName, gameNumber, key, index),
          fileBuffer,
        );
      }

      const zipBuffer = await zip.generateAsync({ type: "nodebuffer" });
      const zipName = `${sanitizeFileName(
        `${info.playerBaseName}_game_${gameNumber}`,
      )}.zip`;

      return new NextResponse(zipBuffer as unknown as BodyInit, {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${zipName}"`,
        },
      });
    }

    const key = keys[fileIndex];

    if (!key) {
      return NextResponse.json(
        { error: "No recording for this game" },
        { status: 404 },
      );
    }

    const fileBuffer = await s3Service.download(key);
    const fileName = buildRecordingFileName(
      info.playerBaseName,
      gameNumber,
      key,
      fileIndex,
    );

    return new NextResponse(fileBuffer as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  } catch (error) {
    console.error("Error downloading recording:", error);
    return NextResponse.json(
      { error: "Failed to download recording" },
      { status: 500 },
    );
  }
}
