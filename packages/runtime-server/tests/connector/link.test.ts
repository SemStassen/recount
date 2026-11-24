import { describe, expect, it } from "@effect/vitest";
import { clientLinksTable, Database, projectLinksTable } from "@recount/db";
import { ClientNotFoundError } from "@recount/domain/client";
import {
  ExternalProjectAlreadyLinkedError,
  LinkClientCommand,
  LinkProjectCommand,
  ProjectAlreadyLinkedError,
} from "@recount/domain/connector";
import { ArchiveProjectCommand } from "@recount/domain/project";
import {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  ExternalScopeId,
  generateUuid,
} from "@recount/kernel";
import { Effect } from "effect";

import { seedClient } from "../../seed/client.ts";
import { seedProject } from "../../seed/project.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { dispatchAs, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const floatScope = {
  provider: "float",
  externalScopeId: ExternalScopeId.make("float"),
} as const;

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();

  const owner = yield* seedUserWithWorkspaceMembership({
    workspace,
    role: "owner",
  });

  return { workspace, dispatch: dispatchAs(owner) };
});

describe("linking a Project", () => {
  it.effect(
    "refuses a Project that has a link and an external project that another Project holds",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const { workspace, dispatch } = yield* setup;

        const linked = yield* seedProject({ workspace, name: "Linked" });
        const other = yield* seedProject({ workspace, name: "Other" });

        const link = LinkProjectCommand.make({
          ...floatScope,
          projectId: linked.id,
          externalProjectId: ExternalProjectId.make("101"),
        });

        yield* dispatch(link);

        const projectTaken = yield* dispatch(
          LinkProjectCommand.make({
            ...link,
            externalProjectId: ExternalProjectId.make("102"),
          })
        ).pipe(Effect.flip);

        const externalProjectTaken = yield* dispatch(
          LinkProjectCommand.make({ ...link, projectId: other.id })
        ).pipe(Effect.flip);

        expect(projectTaken).toStrictEqual(
          new ProjectAlreadyLinkedError({ projectId: linked.id })
        );
        expect(externalProjectTaken).toStrictEqual(
          new ExternalProjectAlreadyLinkedError({ projectId: linked.id })
        );
        expect(
          yield* database.drizzle.select().from(projectLinksTable)
        ).toHaveLength(1);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("links an archived Project", () =>
    Effect.gen(function* () {
      const { workspace, dispatch } = yield* setup;

      const project = yield* seedProject({ workspace });

      yield* dispatch(ArchiveProjectCommand.make({ projectId: project.id }));

      const result = yield* dispatch(
        LinkProjectCommand.make({
          ...floatScope,
          projectId: project.id,
          externalProjectId: ExternalProjectId.make("101"),
        })
      );

      expect(result).toBeNull();
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

describe("linking a Client", () => {
  it.effect(
    "moves an external client's link to the Client and refuses a missing Client",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const { workspace, dispatch } = yield* setup;

        const acme = yield* seedClient({ workspace, name: "Acme" });
        const acmeGroup = yield* seedClient({ workspace, name: "Acme Group" });

        const externalClientId = ExternalClientId.make("1");

        yield* dispatch(
          LinkClientCommand.make({
            ...floatScope,
            clientId: acme.id,
            externalClientId,
          })
        );

        yield* dispatch(
          LinkClientCommand.make({
            ...floatScope,
            clientId: acmeGroup.id,
            externalClientId,
          })
        );

        const missingClientId = ClientId.make(generateUuid());

        const missing = yield* dispatch(
          LinkClientCommand.make({
            ...floatScope,
            clientId: missingClientId,
            externalClientId: ExternalClientId.make("2"),
          })
        ).pipe(Effect.flip);

        expect(missing).toStrictEqual(
          new ClientNotFoundError({ clientId: missingClientId })
        );
        expect(
          (yield* database.drizzle.select().from(clientLinksTable)).map(
            ({ clientId }) => clientId
          )
        ).toStrictEqual([acmeGroup.id]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
