import {
  generateUUID,
  NonEmptyTrimmedString,
  ProjectId,
  WorkspaceId,
} from "@recount/core";
import { Effect } from "effect";
import * as S from "effect/Schema";

const GeneratedProjectId = ProjectId.pipe(
  S.withConstructorDefault(Effect.sync(() => ProjectId.make(generateUUID())))
);

export type Scope = typeof Scope.Type;
export const Scope = S.Struct({
  workspaceId: WorkspaceId,
});

export type Create = typeof Create.Type;
export const Create = S.Struct({
  id: GeneratedProjectId,
  name: NonEmptyTrimmedString,
  isBillable: S.optionalKey(S.Boolean),
});

export type Update = typeof Update.Type;
export const Update = S.Struct({
  name: S.optionalKey(NonEmptyTrimmedString),
  isBillable: S.optionalKey(S.Boolean),
});

export type Type = typeof Schema.Type;
export const Schema = S.Struct({
  id: ProjectId,
  workspaceId: WorkspaceId,
  name: NonEmptyTrimmedString,
  isBillable: S.Boolean,
});

export function create(scope: Scope, data: Create): Type {
  return Schema.make({
    id: data.id,
    workspaceId: scope.workspaceId,
    name: data.name,
    isBillable: data.isBillable ?? false,
  });
}

export function update(project: Type, patch: Update): Type {
  return Schema.make({
    id: project.id,
    workspaceId: project.workspaceId,
    name: patch.name ?? project.name,
    isBillable: patch.isBillable ?? project.isBillable,
  });
}

/* oxlint-disable import/no-self-import oxc/no-barrel-file */
export * as Project from "./project";
