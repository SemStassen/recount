import {
  ArchiveClientCommand,
  UnarchiveClientCommand,
} from "@recount/domain/client";
import type { ClientId } from "@recount/kernel";

import { useMutate } from "#command/use-mutate.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";

const clientFailureMessages = {
  "client/ClientNotFoundError": "This client no longer exists.",
} as const;

export function useClientArchive() {
  const exitToast = useExitToast();
  const { mutate, isPending } = useMutate();

  const archive = async (id: ClientId) => {
    const exit = await mutate(ArchiveClientCommand.make({ clientId: id }));

    exitToast(exit, {
      success: "Client archived",
      failure: "Couldn't archive client",
      errorMessages: clientFailureMessages,
    });
  };

  const unarchive = async (id: ClientId) => {
    const exit = await mutate(UnarchiveClientCommand.make({ clientId: id }));

    exitToast(exit, {
      success: "Client unarchived",
      failure: "Couldn't unarchive client",
      errorMessages: clientFailureMessages,
    });
  };

  return { archive, unarchive, isPending };
}
