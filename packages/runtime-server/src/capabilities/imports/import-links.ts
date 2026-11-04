import type { Client } from "@recount/domain/client";
import type { ProjectIntegration } from "@recount/domain/integrations";
import { canAssignClient } from "@recount/domain/project";
import type { ClientId, ExternalClientId, ProjectId } from "@recount/kernel";

import type {
  ExternalClient,
  ExternalProject,
} from "#capabilities/connections";

import type { ExternalRecords } from "./import-reader.ts";

/** The local records that an Import Source's records are linked to. */
interface ImportLinks {
  readonly clients: ReadonlyArray<{
    readonly externalClientId: ExternalClientId;
    readonly client: Client;
  }>;
  readonly projects: ReadonlyArray<ProjectIntegration>;
}

export type LinkedExternalClient = ExternalClient & {
  readonly clientId: ClientId | null;
};

export type LinkedExternalProject = ExternalProject & {
  readonly projectId: ProjectId | null;
};

/** External records with the local record an Import links each one to. */
interface LinkedExternalRecords {
  readonly clients: ReadonlyArray<LinkedExternalClient>;
  readonly projects: ReadonlyArray<LinkedExternalProject>;
}

/** Preview and apply both decide link state here, so they agree. */
export function linkExternalRecords(
  { clients, projects }: ExternalRecords,
  links: ImportLinks
): LinkedExternalRecords {
  // A link to a Client that cannot get new Projects counts as no link, so the user maps that client again.
  const clientIds = new Map(
    links.clients
      .filter(({ client }) => canAssignClient(client))
      .map(({ externalClientId, client }) => [externalClientId, client.id])
  );

  const projectIds = new Map(
    links.projects.map((projectIntegration) => [
      projectIntegration.externalProjectId,
      projectIntegration.projectId,
    ])
  );

  return {
    clients: clients.map((client) => ({
      ...client,
      clientId: clientIds.get(client.externalId) ?? null,
    })),
    projects: projects.map((project) => ({
      ...project,
      projectId: projectIds.get(project.externalId) ?? null,
    })),
  };
}
