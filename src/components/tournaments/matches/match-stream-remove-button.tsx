"use client";

import { Button } from "@/components/ui/button";
import { ErrorToast } from "@/components/ui/error-toast-content";
import { api } from "@/trpc/react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface MatchStreamRemoveButtonProps {
  streamId: string;
}

/** Small remove control for a stream/VOD entry, shown to owners and admins. */
export function MatchStreamRemoveButton({
  streamId,
}: MatchStreamRemoveButtonProps) {
  const t = useTranslations("tournament.matches.stream");
  const router = useRouter();

  const { mutate, isPending } =
    api.tournaments.matches.removeStream.useMutation({
      onSuccess: () => {
        toast.success(t("removed_toast"));
        router.refresh();
      },
      onError: (err) => toast.error(<ErrorToast message={err.message} />),
    });

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="text-medieval-gold-muted h-5 w-5 shrink-0 hover:text-red-400"
      disabled={isPending}
      title={t("remove_button")}
      aria-label={t("remove_button")}
      onClick={() => mutate({ streamId })}
    >
      <X className="size-3.5" />
    </Button>
  );
}
