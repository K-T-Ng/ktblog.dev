import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { LockState } from "@/lib/admin/use-edit-lock";

const messagesAbout = (noun: string) => ({
  held_elsewhere: {
    title: "This is being edited in another tab or device.",
    text: "You can read it here. Taking over makes the other tab read-only.",
    action: "Take over",
  },
  lost: {
    title: "Editing continued somewhere else.",
    text: "This tab is read-only now. Before you take over, keep any unsaved text: the copy button of the editor takes all the Markdown.",
    action: "Take over",
  },
  failed: {
    title: `Could not open this ${noun} for editing.`,
    text: "Check the connection and try again.",
    action: "Try again",
  },
});

export function LockBanner({
  noun,
  state,
  onTakeOver,
  onTryAgain,
}: {
  noun: string;
  state: LockState;
  onTakeOver: () => void;
  onTryAgain: () => void;
}) {
  if (state === "acquiring" || state === "editing") return null;
  const { title, text, action } = messagesAbout(noun)[state];
  return (
    <Alert className="mb-4">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p>{text}</p>
        <Button
          size="sm"
          className="mt-2"
          onClick={state === "failed" ? onTryAgain : onTakeOver}
        >
          {action}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
