import { generateUuid, ProjectId } from "@recount/kernel";

import { Project, ProjectName, projectDefaults } from "#project";

export type ProjectFixtureInput = Partial<Omit<Project, "name">> & {
  readonly name?: string;
};

/** A Project with the domain defaults for everything a test or seed does not set. */
export const makeProjectFixture = ({
  name = "Test project",
  ...project
}: ProjectFixtureInput = {}) =>
  Project.make({
    ...projectDefaults,
    id: ProjectId.make(generateUuid()),
    name: ProjectName.make(name),
    ...project,
  });
