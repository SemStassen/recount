import {
  ArchiveProjectCommand,
  UnarchiveProjectCommand,
} from "@recount/domain/project";
import type { ProjectId } from "@recount/kernel";

import { useExitToast } from "#hooks/use-exit-toast.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

const projectFailureMessages = {
  "project/ProjectNotFoundError": "This project no longer exists.",
} as const;

export function useProjectArchive() {
  const exitToast = useExitToast();
  const { pushCommands, isPending } = usePushCommands();

  const archive = async (id: ProjectId) => {
    const exit = await pushCommands([
      ArchiveProjectCommand.make({ input: { id } }),
    ]);

    exitToast(exit, {
      success: "Project archived",
      failure: "Couldn't archive project",
      errorMessages: projectFailureMessages,
    });
  };

  const unarchive = async (id: ProjectId) => {
    const exit = await pushCommands([
      UnarchiveProjectCommand.make({ input: { id } }),
    ]);

    exitToast(exit, {
      success: "Project unarchived",
      failure: "Couldn't unarchive project",
      errorMessages: projectFailureMessages,
    });
  };

  return { archive, unarchive, isPending };
}
