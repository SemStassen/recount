import {
  ArchiveProjectCommand,
  CreateProjectCommand,
  DeleteProjectCommand,
  UnarchiveProjectCommand,
} from "@recount/domain/project";
import { mayRunCommand } from "@recount/kernel";
import type { ProjectView } from "@recount/protocol/rpc/project";
import { Icons } from "@recount/ui/icons";
import { Effect, Exit } from "effect";

import { defineAction } from "#action/action.ts";
import type { Action } from "#action/action.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import {
  askConfirmation,
  isOnRoute,
  navigateTo,
  showExitToast,
  withExitToast,
} from "#runtime/ui-services.ts";

import { createProjectDialogHandle } from "./create-project-dialog.tsx";

const notFoundMessages = {
  "project/ProjectNotFoundError": "This project no longer exists.",
} as const;

export const createProjectAction = defineAction({
  id: "project.create",
  label: { short: "New project", full: "New project" },
  icon: Icons.Plus,
  isAvailable: (_, { self }) => mayRunCommand(self.role, CreateProjectCommand),
  run: () =>
    Effect.sync(() => {
      createProjectDialogHandle.open(null);
    }),
});

const archiveProjectAction = defineAction<ProjectView>({
  id: "project.archive",
  label: { short: "Archive", full: "Archive project" },
  icon: Icons.Archive,
  isAvailable: (project, { self }) =>
    project.archivedAt === null &&
    mayRunCommand(self.role, ArchiveProjectCommand),
  run: (project) =>
    withExitToast(
      mutateWorkspace(ArchiveProjectCommand.make({ projectId: project.id })),
      {
        success: "Project archived",
        failure: "Couldn't archive project",
        errorMessages: notFoundMessages,
      }
    ),
});

const unarchiveProjectAction = defineAction<ProjectView>({
  id: "project.unarchive",
  label: { short: "Unarchive", full: "Unarchive project" },
  icon: Icons.Unarchive,
  isAvailable: (project, { self }) =>
    project.archivedAt !== null &&
    mayRunCommand(self.role, UnarchiveProjectCommand),
  run: (project) =>
    withExitToast(
      mutateWorkspace(UnarchiveProjectCommand.make({ projectId: project.id })),
      {
        success: "Project unarchived",
        failure: "Couldn't unarchive project",
        errorMessages: notFoundMessages,
      }
    ),
});

const deleteProjectAction = defineAction<ProjectView>({
  id: "project.delete",
  label: { short: "Delete", full: "Delete project" },
  icon: Icons.Delete,
  isAvailable: (_, { self }) => mayRunCommand(self.role, DeleteProjectCommand),
  run: Effect.fnUntraced(function* (project) {
    const isConfirmed = yield* askConfirmation({
      title: `Delete ${project.name}`,
      description: "Deleted projects are permanently lost.",
      confirmLabel: "Delete project",
    });

    if (!isConfirmed) {
      return;
    }

    const exit = yield* Effect.exit(
      mutateWorkspace(DeleteProjectCommand.make({ projectId: project.id }))
    );

    yield* showExitToast(exit, {
      failure: "Couldn't delete project",
      errorMessages: {
        ...notFoundMessages,
        "project/ProjectInUseError":
          "This project has time entries or spend. Archive it instead.",
      },
    });

    if (Exit.isFailure(exit)) {
      return;
    }

    if (
      yield* isOnRoute({
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/projects/$projectId",
        params: { projectId: project.id },
      })
    ) {
      yield* navigateTo({
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/projects",
        replace: true,
      });
    }
  }),
});

export const projectActions: ReadonlyArray<Action<ProjectView>> = [
  archiveProjectAction,
  unarchiveProjectAction,
  deleteProjectAction,
];
