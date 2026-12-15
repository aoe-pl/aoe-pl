"use client";

import { Button } from "@/components/ui/button";
import { Calendar24 } from "@/components/ui/calendar-24";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ErrorToast } from "@/components/ui/error-toast-content";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { isHttpUrl } from "@/lib/utils";
import { api } from "@/trpc/react";
import type { StreamType } from "@prisma/client";
import { format } from "date-fns";
import { CircleSlash, RadioTower } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

export interface MyMatchStreamEntry {
  id: string;
  streamType: StreamType;
  scheduledStartTime: Date | null;
  vodUrl: string | null;
}

interface MatchStreamPanelProps {
  matchId: string;
  matchDate: Date | null;
  hasStreamUrl: boolean;
  isParticipant: boolean;
  myEntries: MyMatchStreamEntry[];
}

/**
 * Lets a signed-in user add or update stream/VOD entries for a match.
 * Participants can stream their POV; any signed-in user can cast live, stream
 * recorded games, or add a VOD link. One entry per user, match and type.
 */
export function MatchStreamPanel({
  matchId,
  matchDate,
  hasStreamUrl,
  isParticipant,
  myEntries,
}: MatchStreamPanelProps) {
  const t = useTranslations("tournament.matches.stream");
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);

  const defaultStreamType = (): StreamType => {
    const existing = myEntries.find(
      (entry) => entry.streamType !== "POV" || isParticipant,
    );
    if (existing) return existing.streamType;
    return isParticipant ? "POV" : "COMMENTARY";
  };

  const initialStart = matchDate ?? new Date();
  const [date, setDate] = useState<Date>(initialStart);
  const [timeValue, setTimeValue] = useState<string>(
    format(initialStart, "HH:mm"),
  );
  const [streamType, setStreamType] = useState<StreamType>(defaultStreamType());
  const [vodValue, setVodValue] = useState("");

  const { mutate: mark, isPending: isMarking } =
    api.tournaments.matches.markStream.useMutation({
      onSuccess: () => {
        toast.success(t("marked_toast"));
        setDialogOpen(false);
        router.refresh();
      },
      onError: (err) => {
        if (err.message === "STREAM_URL_REQUIRED") {
          toast.error(t("profile_link_required"));
          return;
        }
        if (
          err.message === "VOD_URL_REQUIRED" ||
          err.message.toLowerCase().includes("invalid url")
        ) {
          toast.error(t("vod_invalid_url"));
          return;
        }
        toast.error(<ErrorToast message={err.message} />);
      },
    });

  const { mutate: removeStream, isPending: isRemoving } =
    api.tournaments.matches.removeStream.useMutation({
      onSuccess: () => {
        toast.success(t("removed_toast"));
        setDialogOpen(false);
        router.refresh();
      },
      onError: (err) => toast.error(<ErrorToast message={err.message} />),
    });

  function applyStreamType(next: StreamType) {
    const entry = myEntries.find((item) => item.streamType === next);
    const fallbackStart =
      next === "RECORDED" || !matchDate ? new Date() : matchDate;
    const start = entry?.scheduledStartTime ?? fallbackStart;

    setStreamType(next);
    setDate(start);
    setTimeValue(format(start, "HH:mm"));
    setVodValue(entry?.vodUrl ?? "");
  }

  function openDialog() {
    applyStreamType(defaultStreamType());
    setDialogOpen(true);
  }

  function setTimeOnDate(nextDate: Date, time: string) {
    const [hours, minutes] = time.split(":").map(Number);
    const updated = new Date(nextDate);
    updated.setHours(hours ?? 0, minutes ?? 0, 0, 0);
    return updated;
  }

  function handleSubmitDialog() {
    if (streamType === "VOD") {
      const trimmed = vodValue.trim();
      if (!trimmed) return;

      if (!isHttpUrl(trimmed)) {
        toast.error(t("vod_invalid_url"));
        return;
      }

      mark({ matchId, streamType, vodUrl: trimmed });
      return;
    }

    if (!hasStreamUrl) return;

    mark({
      matchId,
      streamType,
      scheduledStartTime: streamType === "RECORDED" ? date : undefined,
    });
  }

  const isPending = isMarking || isRemoving;
  const canSubmit =
    !isMarking &&
    (streamType === "VOD" ? Boolean(vodValue.trim()) : hasStreamUrl);
  const selectedEntry = myEntries.find(
    (entry) => entry.streamType === streamType,
  );

  return (
    <div className="border-medieval-wood-border space-y-2 border-t pt-4 text-sm">
      <Button
        size="lg"
        variant="gold"
        className="w-full"
        disabled={isPending}
        onClick={openDialog}
      >
        <RadioTower />
        {t("mark_button")}
      </Button>

      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("dialog_title")}</DialogTitle>
            <DialogDescription>{t("dialog_description")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {streamType !== "VOD" && !hasStreamUrl && (
              <p className="text-sm text-amber-400">
                {t("profile_link_required")}{" "}
                <Link
                  href="/profile"
                  className="underline underline-offset-4"
                >
                  {t("profile_link")}
                </Link>
              </p>
            )}

            <div className="space-y-2">
              <div className="text-sm font-medium">{t("type_label")}</div>
              <Select
                value={streamType}
                onValueChange={(next) => applyStreamType(next as StreamType)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={t("type.placeholder")} />
                </SelectTrigger>
                <SelectContent>
                  {isParticipant && (
                    <SelectItem value="POV">{t("type.pov")}</SelectItem>
                  )}
                  <SelectItem value="COMMENTARY">
                    {t("type.commentary")}
                  </SelectItem>
                  <SelectItem value="RECORDED">{t("type.recorded")}</SelectItem>
                  <SelectItem value="VOD">{t("type.vod")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {streamType === "VOD" && (
              <div className="space-y-2">
                <div className="text-sm font-medium">{t("vod_label")}</div>
                <Input
                  value={vodValue}
                  onChange={(e) => setVodValue(e.target.value)}
                  placeholder={t("vod_placeholder")}
                />
              </div>
            )}

            {streamType === "RECORDED" && (
              <Calendar24
                date={date}
                dateLabel={t("date_label")}
                timeLabel={t("time_label")}
                onDateChange={(next) => {
                  if (next) setDate(setTimeOnDate(next, timeValue));
                }}
                timeValue={timeValue}
                onTimeChange={(time) => {
                  setTimeValue(time);
                  setDate(setTimeOnDate(date, time));
                }}
                disablePastDates={false}
              />
            )}
          </div>

          <DialogFooter>
            {selectedEntry && (
              <Button
                variant="wine"
                className="sm:mr-auto"
                onClick={() => removeStream({ streamId: selectedEntry.id })}
                disabled={isPending}
              >
                <CircleSlash />
                {t("remove_button")}
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() => setDialogOpen(false)}
              disabled={isMarking}
            >
              {t("cancel")}
            </Button>
            <Button
              onClick={handleSubmitDialog}
              disabled={!canSubmit}
            >
              {t("confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
