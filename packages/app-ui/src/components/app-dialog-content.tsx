import { DialogContent } from "@recount/ui/dialog";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { useId } from "react";

interface AppDialogContentProps {
  children?: React.ReactNode;
}

export function AppDialogContent({ children }: AppDialogContentProps) {
  const scope = useId();

  return (
    <DialogContent>
      <HotkeysProvider scope={scope} exclusive={true}>
        {children}
      </HotkeysProvider>
    </DialogContent>
  );
}
