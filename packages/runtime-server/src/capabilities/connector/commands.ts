import {
  ClientIntegration,
  ProjectIntegration,
} from "@recount/domain/connector";
import { Schema } from "effect";

/** Links a Client to an external client. A later link for the same external client replaces it. */
export const LinkClientCommand = Schema.Struct(ClientIntegration.fields);

export type LinkClientCommand = typeof LinkClientCommand.Type;

/** Links a Project to an external project. */
export const LinkProjectCommand = Schema.Struct(ProjectIntegration.fields);

export type LinkProjectCommand = typeof LinkProjectCommand.Type;
