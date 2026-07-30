import type { WorkspaceRole } from "@recount/kernel";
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
  TimeTracking: {
    ManageOwn: Permission.make("time-record:manage-own"),
  },
} as const;

const permissionsByRole = {
  Owner: new Set<Permission>([
    Permissions.Project.View,
    Permissions.Project.Manage,
    Permissions.TimeTracking.ManageOwn,
  ]),
  Admin: new Set<Permission>([
    Permissions.Project.View,
    Permissions.Project.Manage,
    Permissions.TimeTracking.ManageOwn,
  ]),
  Member: new Set<Permission>([
    Permissions.Project.View,
    Permissions.TimeTracking.ManageOwn,
  ]),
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
