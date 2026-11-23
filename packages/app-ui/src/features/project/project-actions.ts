import {
  ArchiveProjectCommand,
  CreateProjectCommand,
  DeleteProjectCommand,
  UnarchiveProjectCommand,
} from "@recount/domain/project";
import { mayRunCommand } from "@recount/kernel";
import type { ProjectView } from "@recount/protocol/rpc";
import { Icons } from "@recount/ui/icons";
import { Effect, Exit } from "effect";

import { defineAction } from "#lib/action.ts";
import type { Action, ActionViewer } from "#lib/action.ts";
import { confirm, navigate, toastExit } from "#runtime/action-services.ts";
import { pushCommands } from "#sync/command-outbox.ts";

import { createProjectDialogHandle } from "./create-project-dialog.tsx";

const notFoundMessages = {
  "project/ProjectNotFoundError": "This project no longer exists.",
} as const;

export const createProject = defineAction({
  id: "project.create",
  label: { short: "New project", full: "New project" },
  icon: Icons.Plus,
  isAvailable: (_, { self }) => mayRunCommand(self.role, CreateProjectCommand),
  run: () =>
    Effect.sync(() => {
      createProjectDialogHandle.open(null);
    }),
});

const archiveProject = defineAction<ProjectView>({
  id: "project.archive",
  label: { short: "Archive", full: "Archive project" },
  icon: Icons.Archive,
  isAvailable: (project, { self }) =>
    project.archivedAt === null &&
    mayRunCommand(self.role, ArchiveProjectCommand),
  run: Effect.fnUntraced(function* (
    project: ProjectView,
    { workspace }: ActionViewer
  ) {
    const exit = yield* Effect.exit(
      pushCommands(workspace.id, [
        ArchiveProjectCommand.make({ input: { id: project.id } }),
      ])
    );

    yield* toastExit(exit, {
      success: "Project archived",
      failure: "Couldn't archive project",
      errorMessages: notFoundMessages,
    });
  }),
});

const unarchiveProject = defineAction<ProjectView>({
  id: "project.unarchive",
  label: { short: "Unarchive", full: "Unarchive project" },
  icon: Icons.Unarchive,
  isAvailable: (project, { self }) =>
    project.archivedAt !== null &&
    mayRunCommand(self.role, UnarchiveProjectCommand),
  run: Effect.fnUntraced(function* (
    project: ProjectView,
    { workspace }: ActionViewer
  ) {
    const exit = yield* Effect.exit(
      pushCommands(workspace.id, [
        UnarchiveProjectCommand.make({ input: { id: project.id } }),
      ])
    );

    yield* toastExit(exit, {
      success: "Project unarchived",
      failure: "Couldn't unarchive project",
      errorMessages: notFoundMessages,
    });
  }),
});

const deleteProject = defineAction<ProjectView>({
  id: "project.delete",
  label: { short: "Delete", full: "Delete project" },
  icon: Icons.Delete,
  isAvailable: (_, { self }) => mayRunCommand(self.role, DeleteProjectCommand),
  run: Effect.fnUntraced(function* (
    project: ProjectView,
    { workspace }: ActionViewer
  ) {
    const isConfirmed = yield* confirm({
      title: `Delete ${project.name}`,
      description: "Deleted projects are permanently lost.",
      confirmLabel: "Delete project",
    });

    if (!isConfirmed) {
      return;
    }

    const exit = yield* Effect.exit(
      pushCommands(workspace.id, [
        DeleteProjectCommand.make({ input: { id: project.id } }),
      ])
    );

    yield* toastExit(exit, {
      failure: "Couldn't delete project",
      errorMessages: {
        ...notFoundMessages,
        "project/ProjectInUseError":
          "This project has time entries or spend. Archive it instead.",
      },
    });

    if (Exit.isSuccess(exit)) {
      yield* navigate({
        to: "/$workspaceSlug/projects",
        params: { workspaceSlug: workspace.slug },
      });
    }
  }),
});

export const projectActions: ReadonlyArray<Action<ProjectView>> = [
  archiveProject,
  unarchiveProject,
  deleteProject,
];
