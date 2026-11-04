import {
  ArchiveProjectCommand,
  UnarchiveProjectCommand,
} from "@recount/domain/project";
import type { ProjectId } from "@recount/kernel";

import { useExitToast } from "#hooks/use-exit-toast.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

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
      errorMessages: {
        "project/ProjectNotFoundError": "This project no longer exists.",
      },
    });
  };

  const unarchive = async (id: ProjectId) => {
    const exit = await pushCommands([
      UnarchiveProjectCommand.make({ input: { id } }),
    ]);

    exitToast(exit, {
      success: "Project unarchived",
      failure: "Couldn't unarchive project",
      errorMessages: {
        "project/ProjectNotFoundError": "This project no longer exists.",
      },
    });
  };

  return { archive, unarchive, isPending };
}
