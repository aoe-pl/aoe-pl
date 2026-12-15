"use client";

import { ScheduleMatchDialog } from "@/components/tournaments/calendar/schedule-match-dialog";
import { Button } from "@/components/ui/button";
import { CalendarPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

interface MatchSchedulePanelProps {
  matchId: string;
  matchDate: Date | null;
  player1Name: string;
  player2Name: string;
  groupName: string | null;
}

/**
 * Right-panel scheduling control for a single match. Lets admins or the match
 * participants set or reschedule the match date.
 */
export function MatchSchedulePanel({
  matchId,
  matchDate,
  player1Name,
  player2Name,
  groupName,
}: MatchSchedulePanelProps) {
  const t = useTranslations("tournament.calendar");
  const [dialogOpen, setDialogOpen] = useState(false);
  const isScheduled = matchDate !== null;

  return (
    <div className="space-y-2 text-sm">
      {dialogOpen && (
        <ScheduleMatchDialog
          matchId={matchId}
          defaultDate={matchDate ?? new Date()}
          player1Name={player1Name}
          player2Name={player2Name}
          groupName={groupName}
          canClearDate={isScheduled}
          onClose={() => setDialogOpen(false)}
        />
      )}

      <Button
        size="lg"
        variant="gold"
        className="w-full"
        onClick={() => setDialogOpen(true)}
      >
        <CalendarPlus />
        {isScheduled ? t("schedule.reschedule") : t("schedule.set_date_button")}
      </Button>
    </div>
  );
}
