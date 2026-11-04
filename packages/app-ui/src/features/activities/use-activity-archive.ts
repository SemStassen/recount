import {
  ArchiveActivityCommand,
  UnarchiveActivityCommand,
} from "@recount/domain/activity";
import type { ActivityId } from "@recount/kernel";

import { useExitToast } from "#hooks/use-exit-toast.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

export function useActivityArchive() {
  const exitToast = useExitToast();
  const { pushCommands, isPending } = usePushCommands();

  const archive = async (id: ActivityId) => {
    const exit = await pushCommands([
      ArchiveActivityCommand.make({ input: { id } }),
    ]);

    exitToast(exit, {
      success: "Activity archived",
      failure: "Couldn't archive activity",
      errorMessages: {
        "activity/ActivityNotFoundError": "This activity no longer exists.",
      },
    });
  };

  const unarchive = async (id: ActivityId) => {
    const exit = await pushCommands([
      UnarchiveActivityCommand.make({ input: { id } }),
    ]);

    exitToast(exit, {
      success: "Activity unarchived",
      failure: "Couldn't unarchive activity",
      errorMessages: {
        "activity/ActivityNotFoundError": "This activity no longer exists.",
      },
    });
  };

  return { archive, unarchive, isPending };
}
