import { ClientLink, ProjectLink } from "@recount/domain/connector";
import { membersWith, TaggedCommand } from "@recount/kernel";

/** Links a Client to an external client. A later link for the same external client replaces it. */
export const LinkClientCommand = TaggedCommand(
  "connector/LinkClient",
  ClientLink.fields,
  { access: membersWith("manageImports"), rejects: [] }
);

export type LinkClientCommand = typeof LinkClientCommand.Type;

/** Links a Project to an external project. */
export const LinkProjectCommand = TaggedCommand(
  "connector/LinkProject",
  ProjectLink.fields,
  { access: membersWith("manageImports"), rejects: [] }
);

export type LinkProjectCommand = typeof LinkProjectCommand.Type;
