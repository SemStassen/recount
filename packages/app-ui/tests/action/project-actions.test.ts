import {
  DeleteProjectCommand,
  Project,
  projectDefaults,
  ProjectInUseError,
  ProjectName,
} from "@recount/domain/project";
import { generateUuid, ProjectId, WorkspaceId } from "@recount/kernel";
import { CommandOutcome } from "@recount/protocol/rpc";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Array, Option, Schema } from "effect";
import { describe, expect, it, vi } from "vite-plus/test";

import { projectActions } from "../../src/features/project/project-actions.ts";
import { runActionTest, viewer } from "../harness/action.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const project = {
  ...Project.make({
    id: ProjectId.make(generateUuid()),
    ...projectDefaults,
    name: ProjectName.make("Website"),
  }),
  externalProject: null,
};

const deleteProjectAction = Array.findFirst(
  projectActions,
  ({ id }) => id === "project.delete"
).pipe(Option.getOrThrow);

describe("deleteProjectAction", () => {
  it("deletes the project and goes to the project list", async () => {
    const { pushed, toasts, visited, questions } = await runActionTest(
      deleteProjectAction.run(project, viewer)
    );

    expect(questions.map(({ confirmLabel }) => confirmLabel)).toStrictEqual([
      "Delete project",
    ]);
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
      deleteProjectAction.run(project, viewer),
      { answer: "cancel" }
    );

    expect(pushed).toStrictEqual([]);
    expect(visited).toStrictEqual([]);
  });

  it("keeps its Workspace when the person opens another one while the confirm dialog is up", async () => {
    const openWorkspace = { id: viewer.workspace.id };

    const { calls } = await runActionTest(
      deleteProjectAction.run(project, viewer),
      {
        openWorkspace,
        onConfirm: () => {
          openWorkspace.id = WorkspaceId.make(generateUuid());
        },
      }
    );

    expect(calls.map(({ tag, options }) => ({ tag, options }))).toStrictEqual([
      {
        tag: "sync/push",
        options: { headers: { [workspaceIdHeader]: viewer.workspace.id } },
      },
    ]);
  });

  it("stays on the page and names the reason when the project is in use", async () => {
    const { toasts, visited } = await runActionTest(
      deleteProjectAction.run(project, viewer),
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
