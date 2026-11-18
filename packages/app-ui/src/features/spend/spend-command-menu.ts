import { bindAction } from "#lib/action.ts";
import type { CommandMenuContribution } from "#lib/command-menu.ts";

import { addSpend } from "./spend-actions.ts";

export const spendCommandMenu: CommandMenuContribution = {
  // From the command menu, the dialog asks what the spend is for.
  actions: [bindAction(addSpend, null)],
};
