import { WorkspaceCommand, workspaceMembersWith } from "@recount/kernel";

import { ClientNotFoundError } from "#client";
import { ProjectNotFoundError } from "#project";

import { ClientLink } from "./client/client-link.ts";
import {
  ExternalProjectAlreadyLinkedError,
  ProjectAlreadyLinkedError,
} from "./connector-errors.ts";
import { ProjectLink } from "./project/project-link.ts";

/** Links a Client to an external client. A link of that external client to another Client moves here. */
export const LinkClientCommand = WorkspaceCommand(
  "connector/LinkClient",
  ClientLink.fields,
  {
    access: workspaceMembersWith("manageClients"),
    rejects: [ClientNotFoundError],
  }
);

export type LinkClientCommand = typeof LinkClientCommand.Type;

/** Links a Project to an external project. Each side holds one link at most. */
export const LinkProjectCommand = WorkspaceCommand(
  "connector/LinkProject",
  ProjectLink.fields,
  {
    access: workspaceMembersWith("manageProjects"),
    rejects: [
      ProjectNotFoundError,
      ProjectAlreadyLinkedError,
      ExternalProjectAlreadyLinkedError,
    ],
  }
);

export type LinkProjectCommand = typeof LinkProjectCommand.Type;

export const connectorSyncCommands = [
  LinkClientCommand,
  LinkProjectCommand,
] as const;
