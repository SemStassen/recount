import { UpdateClientCommand } from "@recount/domain/client";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";

import { listClientsQuery } from "#atoms/clients.ts";
import { bindAction } from "#lib/action.ts";
import { defineRecordSource } from "#lib/command-menu.ts";
import type { CommandMenuContribution } from "#lib/command-menu.ts";

import { createClient } from "./client-actions.ts";

export const clientCommandMenu: CommandMenuContribution = {
  actions: [bindAction(createClient, undefined)],
  records: defineRecordSource({
    group: "Clients",
    // The same rule as the Clients pages: whoever may edit them may open them.
    isAvailable: ({ self }) => mayRunCommand(self.role, UpdateClientCommand),
    query: listClientsQuery,
    toRecord: (client) => ({
      id: `client:${client.id}`,
      label: client.name,
      icon: <Icons.UserGroup />,
      detail: client.archivedAt === null ? undefined : "Archived",
      open: ({ navigate }) => {
        void navigate({
          to: "/$workspaceSlug/clients/$clientId",
          params: (params) => ({ ...params, clientId: client.id }),
        });
      },
    }),
  }),
};
