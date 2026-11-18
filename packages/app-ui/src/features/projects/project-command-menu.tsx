import { UpdateProjectCommand } from "@recount/domain/project";
import { mayRunCommand } from "@recount/kernel";

import { listProjectsQuery } from "#atoms/projects.ts";
import { ColorDot } from "#components/color-dot.tsx";
import { bindAction } from "#lib/action.ts";
import { defineRecordSource } from "#lib/command-menu.ts";
import type { CommandMenuContribution } from "#lib/command-menu.ts";

import { createProject } from "./project-actions.ts";

export const projectCommandMenu: CommandMenuContribution = {
  actions: [bindAction(createProject, undefined)],
  records: defineRecordSource({
    group: "Projects",
    // The same rule as the Projects pages: whoever may edit them may open them.
    isAvailable: ({ self }) => mayRunCommand(self.role, UpdateProjectCommand),
    query: listProjectsQuery,
    toRecord: (project) => ({
      id: `project:${project.id}`,
      label: project.name,
      icon: <ColorDot color={project.color} />,
      detail: project.archivedAt === null ? undefined : "Archived",
      open: ({ navigate }) => {
        void navigate({
          to: "/$workspaceSlug/projects/$projectId",
          params: (params) => ({ ...params, projectId: project.id }),
        });
      },
    }),
  }),
};
