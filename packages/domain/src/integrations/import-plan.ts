import type {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  ProjectId,
} from "@recount/kernel";

interface LinkedExternalClient {
  readonly externalId: ExternalClientId;
  readonly clientId: ClientId | null;
}

interface LinkedExternalProject {
  readonly externalId: ExternalProjectId;
  readonly externalClientId: ExternalClientId | null;
  readonly projectId: ProjectId | null;
}

/**
 * What an Import creates from the selected external projects: each one that is not linked yet,
 * and each external client that those Projects need but that has no Client. The import
 * assistant asks for a choice for exactly these clients, and apply requires one.
 */
export function planImport<
  Client extends LinkedExternalClient,
  Project extends LinkedExternalProject,
>(
  records: {
    readonly clients: ReadonlyArray<Client>;
    readonly projects: ReadonlyArray<Project>;
  },
  externalProjectIds: Iterable<ExternalProjectId>
) {
  const selected = new Set(externalProjectIds);

  const projects = records.projects.filter(
    (project) => project.projectId === null && selected.has(project.externalId)
  );

  const neededClientIds = new Set(
    projects.flatMap((project) =>
      project.externalClientId === null ? [] : [project.externalClientId]
    )
  );

  const clients = records.clients.filter(
    (client) =>
      client.clientId === null && neededClientIds.has(client.externalId)
  );

  return { projects, clients };
}
