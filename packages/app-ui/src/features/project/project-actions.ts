import {
  ArchiveProjectCommand,
  CreateProjectCommand,
  DeleteProjectCommand,
  UnarchiveProjectCommand,
} from "@recount/domain/project";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { Exit } from "effect";

import type { ProjectView } from "#atoms/project.ts";
import { defineAction } from "#lib/action.ts";
import type { Action } from "#lib/action.ts";

import { createProjectDialogHandle } from "./create-project-dialog.tsx";

const notFoundMessages = {
  "project/ProjectNotFoundError": "This project no longer exists.",
} as const;

export const createProject = defineAction({
  id: "project.create",
  label: "New project",
  icon: Icons.Plus,
  isAvailable: (_, { self }) => mayRunCommand(self.role, CreateProjectCommand),
  run: () => {
    createProjectDialogHandle.open(null);
  },
});

const archiveProject = defineAction<ProjectView>({
  id: "project.archive",
  label: "Archive",
  commandLabel: "Archive project",
  icon: Icons.Archive,
  isAvailable: (project, { self }) =>
    project.archivedAt === null &&
    mayRunCommand(self.role, ArchiveProjectCommand),
  run: async (project, { pushCommands, exitToast }) => {
    const exit = await pushCommands([
      ArchiveProjectCommand.make({ input: { id: project.id } }),
    ]);

    exitToast(exit, {
      success: "Project archived",
      failure: "Couldn't archive project",
      errorMessages: notFoundMessages,
    });

    return exit;
  },
});

const unarchiveProject = defineAction<ProjectView>({
  id: "project.unarchive",
  label: "Unarchive",
  commandLabel: "Unarchive project",
  icon: Icons.Unarchive,
  isAvailable: (project, { self }) =>
    project.archivedAt !== null &&
    mayRunCommand(self.role, UnarchiveProjectCommand),
  run: async (project, { pushCommands, exitToast }) => {
    const exit = await pushCommands([
      UnarchiveProjectCommand.make({ input: { id: project.id } }),
    ]);

    exitToast(exit, {
      success: "Project unarchived",
      failure: "Couldn't unarchive project",
      errorMessages: notFoundMessages,
    });

    return exit;
  },
});

const deleteProject = defineAction<ProjectView>({
  id: "project.delete",
  label: "Delete",
  commandLabel: "Delete project",
  icon: Icons.Delete,
  hotkey: "Mod+Backspace",
  isAvailable: (_, { self }) => mayRunCommand(self.role, DeleteProjectCommand),
  run: async (project, { confirm, pushCommands, exitToast, navigate }) =>
    await confirm(
      {
        title: `Delete ${project.name}`,
        description: "Deleted projects are permanently lost.",
        confirmLabel: "Delete project",
      },
      async () => {
        const exit = await pushCommands([
          DeleteProjectCommand.make({ input: { id: project.id } }),
        ]);

        exitToast(exit, {
          failure: "Couldn't delete project",
          errorMessages: {
            ...notFoundMessages,
            "project/ProjectInUseError":
              "This project has time entries or spend. Archive it instead.",
          },
        });

        if (Exit.isSuccess(exit)) {
          void navigate({ to: "/$workspaceSlug/projects" });
        }

        return exit;
      }
    ),
});

/** Every action on one Project, in the order surfaces show them. */
export const projectActions: ReadonlyArray<Action<ProjectView>> = [
  archiveProject,
  unarchiveProject,
  deleteProject,
];
