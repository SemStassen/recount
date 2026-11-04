import {
  ArchiveClientCommand,
  UnarchiveClientCommand,
} from "@recount/domain/client";
import type { ClientId } from "@recount/kernel";

import { useExitToast } from "#hooks/use-exit-toast.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

export function useClientArchive() {
  const exitToast = useExitToast();
  const { pushCommands, isPending } = usePushCommands();

  const archive = async (id: ClientId) => {
    const exit = await pushCommands([
      ArchiveClientCommand.make({ input: { id } }),
    ]);

    exitToast(exit, {
      success: "Client archived",
      failure: "Couldn't archive client",
      errorMessages: {
        "client/ClientNotFoundError": "This client no longer exists.",
      },
    });
  };

  const unarchive = async (id: ClientId) => {
    const exit = await pushCommands([
      UnarchiveClientCommand.make({ input: { id } }),
    ]);

    exitToast(exit, {
      success: "Client unarchived",
      failure: "Couldn't unarchive client",
      errorMessages: {
        "client/ClientNotFoundError": "This client no longer exists.",
      },
    });
  };

  return { archive, unarchive, isPending };
}
