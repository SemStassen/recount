import { generateUUID, ProjectId, WorkspaceId } from "@recount/kernel";
import { Project, ProjectCommands, ProjectRepository } from "@recount/project";
import { Layer } from "effect";

export const makeProjectIdFixture = () => ProjectId.make(generateUUID());

export const makeProjectFixtures = () => {
  const workspaceId = WorkspaceId.make(generateUUID());

  return {
    workspaceId,
    otherWorkspaceId: WorkspaceId.make(generateUUID()),
    projectId: makeProjectIdFixture(),
    otherProjectId: makeProjectIdFixture(),
    scope: { workspaceId },
  } as const;
};

export const makeProjectFixture = (
  fixtures: ReturnType<typeof makeProjectFixtures>,
  input: {
    readonly id?: Project["id"];
    readonly workspaceId?: Project["workspaceId"];
    readonly name?: string;
    readonly isBillable?: boolean;
  } = {}
) =>
  Project.make({
    id: input.id ?? fixtures.projectId,
    workspaceId: input.workspaceId ?? fixtures.workspaceId,
    name: input.name ?? "Internal",
    isBillable: input.isBillable ?? false,
  });

export const makeProjectTestLayer = (
  repository: ProjectRepository["Service"]
) => {
  const repositoryLayer = Layer.succeed(ProjectRepository, repository);
  const commandsLayer = ProjectCommands.layer.pipe(
    Layer.provide(repositoryLayer)
  );

  return Layer.merge(repositoryLayer, commandsLayer);
};
