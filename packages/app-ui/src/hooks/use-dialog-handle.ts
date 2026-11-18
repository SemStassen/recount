import { createDialogHandle } from "@recount/ui/dialog";
import { useState } from "react";

export function useDialogHandle<Payload = unknown>() {
  // oxlint-disable-next-line react/hook-use-state -- Base UI uses the same handle for the lifetime of the dialog and its triggers.
  const [handle] = useState(createDialogHandle<Payload>);

  return handle;
}
