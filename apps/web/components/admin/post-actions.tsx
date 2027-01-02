import { EllipsisIcon } from "lucide-react";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AdminPostSummary } from "@/lib/api/admin";
import type { Confirmed } from "@/lib/admin/use-content-editor";
import type { PublicationAction } from "@/lib/admin/use-publication";

const CONFIRMATIONS = {
  discard: {
    title: "Discard changes?",
    text: "The text goes back to what readers see now. You cannot undo this.",
    action: "Discard changes",
    variant: "destructive",
  },
  unpublish: {
    title: "Unpublish this?",
    action: "Unpublish",
    variant: "default",
  },
  delete: {
    title: "Delete this draft?",
    text: "It is removed for good. You cannot undo this.",
    action: "Delete",
    variant: "destructive",
  },
} as const satisfies Record<Confirmed, unknown>;

/** The Publish button and the menu of what else can be done with an item. */
export function PostActions({
  status,
  disabled,
  pending,
  unpublishWarning,
  deleteWarning,
  onPublish,
  onConfirmed,
}: {
  status: AdminPostSummary["status"];
  disabled: boolean;
  pending: PublicationAction | null;
  /** Left out for an item that is always public. */
  unpublishWarning?: string;
  /** Said instead of the usual when deleting takes more along. */
  deleteWarning?: string;
  onPublish: () => void;
  onConfirmed: (action: Confirmed) => void;
}) {
  const [asking, setAsking] = useState<Confirmed>("discard");
  const [open, setOpen] = useState(false);
  const draft = status === "draft";
  const off = disabled || pending !== null;
  const confirmation = CONFIRMATIONS[asking];
  const { title, action, variant } = confirmation;
  const usual = "text" in confirmation ? confirmation.text : unpublishWarning;
  const text = asking === "delete" ? (deleteWarning ?? usual) : usual;

  function ask(about: Confirmed) {
    setAsking(about);
    setOpen(true);
  }

  return (
    <>
      <Button size="sm" disabled={off} onClick={onPublish}>
        {pending === "publish" ? "Publishing…" : "Publish"}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={off}
          render={
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="More actions"
            />
          }
        >
          <EllipsisIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          <DropdownMenuItem disabled={draft} onClick={() => ask("discard")}>
            Discard changes
          </DropdownMenuItem>
          {unpublishWarning ? (
            <>
              <DropdownMenuItem
                disabled={draft}
                onClick={() => ask("unpublish")}
              >
                Unpublish
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                disabled={!draft}
                onClick={() => ask("delete")}
              >
                Delete…
              </DropdownMenuItem>
              {draft ? null : (
                <p className="text-muted-foreground border-t px-1.5 py-1 text-xs">
                  Unpublish first to delete.
                </p>
              )}
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{text}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={variant}
              onClick={() => {
                setOpen(false);
                onConfirmed(asking);
              }}
            >
              {action}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
