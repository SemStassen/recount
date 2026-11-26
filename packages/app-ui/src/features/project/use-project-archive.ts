import {
  ArchiveProjectCommand,
  UnarchiveProjectCommand,
} from "@recount/domain/project";
import type { ProjectId } from "@recount/kernel";

import { useMutate } from "#command/use-mutate.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";

const projectFailureMessages = {
  "project/ProjectNotFoundError": "This project no longer exists.",
} as const;

export function useProjectArchive() {
  const exitToast = useExitToast();
  const { mutate, isPending } = useMutate();

  const archive = async (id: ProjectId) => {
    const exit = await mutate(ArchiveProjectCommand.make({ projectId: id }));

    exitToast(exit, {
      success: "Project archived",
      failure: "Couldn't archive project",
      errorMessages: projectFailureMessages,
    });
  };

  const unarchive = async (id: ProjectId) => {
    const exit = await mutate(UnarchiveProjectCommand.make({ projectId: id }));

    exitToast(exit, {
      success: "Project unarchived",
      failure: "Couldn't unarchive project",
      errorMessages: projectFailureMessages,
    });
  };

  return { archive, unarchive, isPending };
}
