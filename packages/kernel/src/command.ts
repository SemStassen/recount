import { Effect, Schema } from "effect";

import { CommandId } from "./ids.ts";
import type { AuthorizationError, WorkspacePermission } from "./policy.ts";
import { generateUuid } from "./utils.ts";

/**
 * A Command that a client can push: an envelope around an `input`. The tag names the Command on
 * the wire and in the Command Log, so it never changes after a release. The client makes the
 * `commandId`, so a retry is deduplicated. `permission` is what the caller's Workspace Role must
 * grant, or null when every Workspace Member may push it. `rejects` lists every error the owning
 * Operation can refuse the Command with. It starts with `AuthorizationError` when a permission
 * or a policy can refuse the Command; a Command with a permission does not compile without it.
 */
export const TaggedCommand = <
  const Tag extends string,
  const Fields extends Schema.Struct.Fields,
  const Permission extends WorkspacePermission | null,
  const Rejects extends (Permission extends null
    ? ReadonlyArray<Schema.Top>
    : readonly [typeof AuthorizationError, ...ReadonlyArray<Schema.Top>]),
>(
  tag: Tag,
  fields: Fields,
  options: { readonly permission: Permission; readonly rejects: Rejects }
) =>
  Object.assign(
    Schema.TaggedStruct(tag, {
      commandId: CommandId.pipe(
        Schema.withConstructorDefault(
          Effect.sync(() => CommandId.make(generateUuid()))
        )
      ),
      input: Schema.Struct(fields),
    }),
    options
  );

export type CommandRejection<
  Command extends { readonly rejects: ReadonlyArray<Schema.Top> },
> = Command["rejects"][number]["Type"];
