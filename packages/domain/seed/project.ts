import { generateUuid, ProjectId } from "@recount/kernel";

import { Project, ProjectName, projectDefaults } from "#project";

export type ProjectSeedInput = Partial<Omit<Project, "name">> & {
  readonly name?: string;
};

/** A Project with the domain defaults for everything a test or seed does not set. */
export const makeProjectSeed = ({
  name = "Test project",
  ...project
}: ProjectSeedInput = {}) =>
  Project.make({
    ...projectDefaults,
    id: ProjectId.make(generateUuid()),
    name: ProjectName.make(name),
    ...project,
  });
