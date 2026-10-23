import type { Client } from "@recount/domain/client";
import { Project, ProjectName, projectDefaults } from "@recount/domain/project";
import { generateUUID, ProjectId } from "@recount/kernel";

/** Construct a Project, optionally for a Client, without persisting it; `Given.Project` places it in a Workspace. */
export const makeProjectFixture = ({
  client,
  name = "Test project",
}: {
  readonly client?: Client;
  readonly name?: string;
} = {}) =>
  Project.make({
    ...projectDefaults,
    id: ProjectId.make(generateUUID()),
    clientId: client?.id ?? null,
    name: ProjectName.make(name),
  });
