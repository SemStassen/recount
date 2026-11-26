import {
  ArchiveActivityCommand,
  UnarchiveActivityCommand,
} from "@recount/domain/activity";
import type { ActivityId } from "@recount/kernel";

import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useMutate } from "#sync/use-mutate.ts";

const activityFailureMessages = {
  "activity/ActivityNotFoundError": "This activity no longer exists.",
} as const;

export function useActivityArchive() {
  const exitToast = useExitToast();
  const { mutate, isPending } = useMutate();

  const archive = async (id: ActivityId) => {
    const exit = await mutate(ArchiveActivityCommand.make({ activityId: id }));

    exitToast(exit, {
      success: "Activity archived",
      failure: "Couldn't archive activity",
      errorMessages: activityFailureMessages,
    });
  };

  const unarchive = async (id: ActivityId) => {
    const exit = await mutate(
      UnarchiveActivityCommand.make({ activityId: id })
    );

    exitToast(exit, {
      success: "Activity unarchived",
      failure: "Couldn't unarchive activity",
      errorMessages: activityFailureMessages,
    });
  };

  return { archive, unarchive, isPending };
}
