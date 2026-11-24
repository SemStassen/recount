import {
  ArchiveActivityCommand,
  UnarchiveActivityCommand,
} from "@recount/domain/activity";
import type { ActivityId } from "@recount/kernel";

import { useExitToast } from "#hooks/use-exit-toast.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

const activityFailureMessages = {
  "activity/ActivityNotFoundError": "This activity no longer exists.",
} as const;

export function useActivityArchive() {
  const exitToast = useExitToast();
  const { pushCommands, isPending } = usePushCommands();

  const archive = async (id: ActivityId) => {
    const exit = await pushCommands([
      ArchiveActivityCommand.make({ activityId: id }),
    ]);

    exitToast(exit, {
      success: "Activity archived",
      failure: "Couldn't archive activity",
      errorMessages: activityFailureMessages,
    });
  };

  const unarchive = async (id: ActivityId) => {
    const exit = await pushCommands([
      UnarchiveActivityCommand.make({ activityId: id }),
    ]);

    exitToast(exit, {
      success: "Activity unarchived",
      failure: "Couldn't unarchive activity",
      errorMessages: activityFailureMessages,
    });
  };

  return { archive, unarchive, isPending };
}
