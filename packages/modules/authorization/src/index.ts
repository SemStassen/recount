import type { WorkspaceRole } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

export type Permission = typeof Permission.Type;
export const Permission = Schema.NonEmptyString.check(
  Schema.isPattern(/^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/u)
).pipe(Schema.brand("Permission"));

export const Permissions = {
  Project: {
    View: Permission.make("project:view"),
    Create: Permission.make("project:create"),
    Update: Permission.make("project:update"),
    Delete: Permission.make("project:delete"),
  },
  TimeTracking: {
    ManageOwn: Permission.make("time-tracking:manage-own"),
  },
} as const;

const permissionsByRole = {
  owner: new Set<Permission>([
    Permissions.Project.View,
    Permissions.Project.Create,
    Permissions.Project.Update,
    Permissions.Project.Delete,
    Permissions.TimeTracking.ManageOwn,
  ]),
  admin: new Set<Permission>([
    Permissions.Project.View,
    Permissions.Project.Create,
    Permissions.Project.Update,
    Permissions.Project.Delete,
    Permissions.TimeTracking.ManageOwn,
  ]),
  member: new Set<Permission>([
    Permissions.Project.View,
    Permissions.TimeTracking.ManageOwn,
  ]),
} satisfies Record<WorkspaceRole, ReadonlySet<Permission>>;

export class AuthorizationDeniedError extends Schema.TaggedError<AuthorizationDeniedError>()(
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
