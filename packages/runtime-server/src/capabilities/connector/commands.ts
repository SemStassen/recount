import { Schema } from "effect";

import { ClientLink } from "./client/client-link.ts";
import { ProjectLink } from "./project/project-link.ts";

/** Links a Client to an external client. A later link for the same external client replaces it. */
export const LinkClientCommand = Schema.Struct(ClientLink.fields);

export type LinkClientCommand = typeof LinkClientCommand.Type;

export const LinkProjectCommand = Schema.Struct(ProjectLink.fields);

export type LinkProjectCommand = typeof LinkProjectCommand.Type;
