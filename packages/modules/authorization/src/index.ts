import type { WorkspaceRole } from "@recount/core";
import { Context, Effect, Layer, Schema } from "effect";

export type Permission = typeof Permission.Type;
export const Permission = Schema.NonEmptyString.check(
  Schema.isPattern(/^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/u)
).pipe(Schema.brand("Permission"));

export const Permissions = {
  Project: {
    View: Permission.make("project:view"),
    Manage: Permission.make("project:manage"),
  },
} as const;

const permissionsByRole = {
  Owner: new Set<Permission>([
    Permissions.Project.View,
    Permissions.Project.Manage,
  ]),
  Admin: new Set<Permission>([
    Permissions.Project.View,
    Permissions.Project.Manage,
  ]),
  Member: new Set<Permission>([Permissions.Project.View]),
} satisfies Record<WorkspaceRole, ReadonlySet<Permission>>;

export class AuthorizationDeniedError extends Schema.TaggedErrorClass<AuthorizationDeniedError>()(
  "authorization/AuthorizationDeniedError",
  {
    permission: Permission,
  }
) {}

interface AuthorizationShape {
  readonly require: (params: {
    readonly permission: Permission;
    readonly role: WorkspaceRole;
  }) => Effect.Effect<void, AuthorizationDeniedError>;
}

export class Authorization extends Context.Service<
  Authorization,
  AuthorizationShape
>()("@recount/authorization/Authorization") {
  static readonly layer = Layer.succeed(
    Authorization,
    Authorization.of({
      require: ({ permission, role }) =>
        permissionsByRole[role].has(permission)
          ? Effect.void
          : Effect.fail(new AuthorizationDeniedError({ permission })),
    })
  );
}
