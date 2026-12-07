import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { defineAction } from "#action/action.ts";

import { supportDialogHandle } from "./support-dialog.tsx";

export const contactSupportAction = defineAction({
  id: "support.contact",
  label: "Contact us",
  icon: Icons.Edit,
  isAvailable: () => true,
  run: () =>
    Effect.sync(() => {
      supportDialogHandle.open(null);
    }),
});
