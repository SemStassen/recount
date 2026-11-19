import {
  DeleteProjectCommand,
  Project,
  projectDefaults,
  ProjectInUseError,
  ProjectName,
} from "@recount/domain/project";
import { WorkspaceName } from "@recount/domain/workspace";
import {
  ActiveWorkspaceMember,
  WorkspaceMemberUsername,
} from "@recount/domain/workspace-member";
import {
  generateUuid,
  ProjectId,
  Slug,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { CommandOutcome } from "@recount/protocol/rpc/v1";
import { Array, DateTime, Option, Schema } from "effect";
import { describe, expect, it, vi } from "vite-plus/test";

import { projectActions } from "../../src/features/project/project-actions.ts";
import type { ActionViewer } from "../../src/lib/action.ts";
import { runActionTest } from "../harness/action.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const viewer: ActionViewer = {
  self: {
    ...ActiveWorkspaceMember.make({
      status: "active",
      id: WorkspaceMemberId.make(generateUuid()),
      username: WorkspaceMemberUsername.make("Owner"),
      avatarFileId: null,
      userId: UserId.make(generateUuid()),
      role: "owner",
    }),
    avatarUrl: null,
    createdAt: DateTime.nowUnsafe(),
  },
  workspace: {
    id: WorkspaceId.make(generateUuid()),
    name: WorkspaceName.make("Design"),
    slug: Slug.make("design"),
    timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
    logoUrl: null,
  },
};

const project = {
  ...Project.make({
    id: ProjectId.make(generateUuid()),
    ...projectDefaults,
    name: ProjectName.make("Website"),
  }),
  externalProject: null,
};

const deleteProject = Array.findFirst(
  projectActions,
  ({ id }) => id === "project.delete"
).pipe(Option.getOrThrow);

describe("deleteProject", () => {
  it("deletes the project and goes to the project list", async () => {
    const { pushed, toasts, visited } = await runActionTest(
      deleteProject.run(project, viewer)
    );

    expect(pushed).toHaveLength(1);
    expect(
      pushed
        .filter(Schema.is(DeleteProjectCommand))
        .map(({ input }) => input.id)
    ).toStrictEqual([project.id]);
    expect(toasts).toStrictEqual([]);
    expect(visited).toStrictEqual(["/$workspaceSlug/projects"]);
  });

  it("writes nothing when the person cancels", async () => {
    const { pushed, visited } = await runActionTest(
      deleteProject.run(project, viewer),
      { answer: "cancel" }
    );

    expect(pushed).toStrictEqual([]);
    expect(visited).toStrictEqual([]);
  });

  it("stays on the page and names the reason when the project is in use", async () => {
    const { toasts, visited } = await runActionTest(
      deleteProject.run(project, viewer),
      {
        respond: (commands) =>
          commands.map(({ commandId }) =>
            CommandOutcome.cases.Rejected.make({
              commandId,
              error: new ProjectInUseError({ projectId: project.id }),
            })
          ),
      }
    );

    expect(toasts).toStrictEqual([
      {
        type: "error",
        title: "Couldn't delete project",
        description:
          "This project has time entries or spend. Archive it instead.",
      },
    ]);
    expect(visited).toStrictEqual([]);
  });
});
