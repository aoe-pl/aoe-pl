"use client";

import { Button } from "@/components/ui/button";
import { Calendar24 } from "@/components/ui/calendar-24";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/trpc/react";
import { format } from "date-fns";
import { CalendarX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

interface ScheduleMatchDialogProps {
  matchId: string;
  defaultDate: Date;
  player1Name: string;
  player2Name: string;
  groupName?: string | null;
  canClearDate?: boolean;
  onClose: () => void;
}

// Dialog for scheduling a match through the calendar.
export function ScheduleMatchDialog({
  matchId,
  defaultDate,
  player1Name,
  player2Name,
  groupName,
  canClearDate = false,
  onClose,
}: ScheduleMatchDialogProps) {
  const router = useRouter();
  const t = useTranslations("tournament.calendar");
  const [matchDate, setMatchDate] = useState<Date>(defaultDate);
  const [timeValue, setTimeValue] = useState<string>(
    format(defaultDate, "HH:mm"),
  );

  const { mutate, isPending: isScheduling } =
    api.tournaments.matches.scheduleMatch.useMutation({
      onSuccess: () => {
        router.refresh();
        onClose();
      },
    });

  const { mutate: unschedule, isPending: isClearing } =
    api.tournaments.matches.unscheduleMatch.useMutation({
      onSuccess: () => {
        router.refresh();
        onClose();
      },
    });

  const isPending = isScheduling || isClearing;

  // TODO For team games, show team names instead of player names. This requires some changes to the data fetching to include team info in the match rows.
  function handleSubmit() {
    mutate({ id: matchId, matchDate });
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("schedule.title")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <p className="text-sm font-medium">
            {player1Name} <span className="text-muted-foreground">vs</span>{" "}
            {player2Name}
          </p>
          {groupName && (
            <p className="text-muted-foreground text-sm">{groupName}</p>
          )}
          <Calendar24
            date={matchDate}
            dateLabel={t("schedule.date_label")}
            timeLabel={t("schedule.time_label")}
            onDateChange={(date) => {
              if (date) {
                const [h, m] = timeValue.split(":").map(Number);
                date.setHours(h ?? 0, m ?? 0);
                setMatchDate(date);
              }
            }}
            timeValue={timeValue}
            onTimeChange={(time) => {
              setTimeValue(time);
              const [h, m] = time.split(":").map(Number);
              const updated = new Date(matchDate);
              updated.setHours(h ?? 0, m ?? 0);
              setMatchDate(updated);
            }}
          />
        </div>
        <DialogFooter>
          {canClearDate && (
            <ConfirmDialog
              trigger={
                <Button
                  variant="wine"
                  className="sm:mr-auto"
                  disabled={isPending}
                >
                  <CalendarX />
                  {t("schedule.clear_date_button")}
                </Button>
              }
              title={t("schedule.clear_date_confirm_title")}
              description={t("schedule.clear_date_confirm_description")}
              cancelLabel={t("schedule.cancel_button")}
              confirmLabel={t("schedule.clear_date_confirm_button")}
              onConfirm={() => unschedule({ id: matchId })}
            />
          )}
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isPending}
          >
            {t("schedule.cancel_button")}
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isPending}
          >
            {isScheduling ? t("schedule.saving") : t("schedule.confirm_button")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
