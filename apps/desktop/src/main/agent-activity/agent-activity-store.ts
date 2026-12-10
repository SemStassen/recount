import {
  AgentActivitySettings,
  AgentProvider,
  AgentRepoMappingTarget,
  AgentRepository,
} from "@recount/app-ui/host";
import type {
  AgentRepoMappingUpdate,
  AgentConfirmedSpendRecord,
  AgentReleaseSpendRecord,
} from "@recount/app-ui/host";
import { CalendarDate, SpendId } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Context, Effect, Layer, Path, Schema } from "effect";

import { makeJsonDocument } from "../json-document.ts";
import type { ResolvedGitRepository } from "./git-repository.ts";

const StoredCwdRepository = Schema.Struct({
  repoKey: Schema.String,
  name: Schema.String,
});

const StoredSpendConfirmation = Schema.Struct({
  workspaceDay: CalendarDate,
  repoKey: Schema.String,
  provider: AgentProvider,
  spendId: SpendId,
  eventIds: Schema.Array(Schema.String),
});

export type StoredSpendConfirmation = typeof StoredSpendConfirmation.Type;

const AgentActivityStoreState = Schema.Struct({
  settings: AgentActivitySettings,
  cwdCache: Schema.Record(Schema.String, StoredCwdRepository),
  repositories: Schema.Record(Schema.String, AgentRepository),
  mappingsByWorkspace: Schema.Record(
    Schema.String,
    Schema.Record(Schema.String, AgentRepoMappingTarget)
  ),
  confirmationsByWorkspace: Schema.Record(
    Schema.String,
    Schema.Array(StoredSpendConfirmation)
  ),
});

type AgentActivityStoreState = typeof AgentActivityStoreState.Type;

const initialState: AgentActivityStoreState = {
  settings: { enabled: false },
  cwdCache: {},
  repositories: {},
  mappingsByWorkspace: {},
  confirmationsByWorkspace: {},
};

interface AgentActivityStoreShape {
  readonly get: Effect.Effect<AgentActivityStoreState>;
  readonly getSettings: Effect.Effect<AgentActivitySettings>;
  readonly setSettings: (
    settings: AgentActivitySettings
  ) => Effect.Effect<AgentActivitySettings>;
  readonly recordDiscoveredRepositories: (update: {
    readonly cwdEntries: Readonly<Record<string, ResolvedGitRepository>>;
    readonly repositories: ReadonlyArray<AgentRepository>;
  }) => Effect.Effect<void>;
  readonly setRepositoryMapping: (
    update: AgentRepoMappingUpdate
  ) => Effect.Effect<void>;
  readonly recordConfirmedSpend: (
    record: AgentConfirmedSpendRecord
  ) => Effect.Effect<void>;
  readonly releaseConfirmedSpend: (
    record: AgentReleaseSpendRecord
  ) => Effect.Effect<void>;
}

export class AgentActivityStore extends Context.Service<
  AgentActivityStore,
  AgentActivityStoreShape
>()("@recount/desktop/AgentActivityStore") {
  static readonly layer = (directory: string) =>
    Layer.effect(
      AgentActivityStore,
      Effect.gen(function* () {
        const path = yield* Path.Path;

        const document = yield* makeJsonDocument({
          schema: AgentActivityStoreState,
          filePath: path.join(directory, "agent-activity.json"),
          initial: initialState,
        });

        return AgentActivityStore.of({
          get: document.get,
          getSettings: document.get.pipe(
            Effect.map(({ settings }) => settings)
          ),
          setSettings: (settings) =>
            document
              .update((current) => ({ ...current, settings }))
              .pipe(Effect.map((state) => state.settings)),
          recordDiscoveredRepositories: ({ cwdEntries, repositories }) =>
            document
              .update((current) => {
                let hasChanged = false;
                const nextCwdCache = { ...current.cwdCache };

                for (const [cwdHashKey, repo] of Object.entries(cwdEntries)) {
                  const existing = nextCwdCache[cwdHashKey];

                  if (
                    existing === undefined ||
                    existing.repoKey !== repo.repoKey ||
                    existing.name !== repo.name
                  ) {
                    nextCwdCache[cwdHashKey] = repo;
                    hasChanged = true;
                  }
                }

                const nextRepositories = { ...current.repositories };

                for (const repository of repositories) {
                  const existing = nextRepositories[repository.repoKey];

                  if (
                    existing === undefined ||
                    existing.name !== repository.name ||
                    repository.lastSeenAt.epochMilliseconds >
                      existing.lastSeenAt.epochMilliseconds
                  ) {
                    nextRepositories[repository.repoKey] = {
                      repoKey: repository.repoKey,
                      name: repository.name,
                      lastSeenAt:
                        existing !== undefined &&
                        existing.lastSeenAt.epochMilliseconds >
                          repository.lastSeenAt.epochMilliseconds
                          ? existing.lastSeenAt
                          : repository.lastSeenAt,
                    };
                    hasChanged = true;
                  }
                }

                if (!hasChanged) {
                  return current;
                }

                return {
                  ...current,
                  cwdCache: nextCwdCache,
                  repositories: nextRepositories,
                };
              })
              .pipe(Effect.asVoid),
          setRepositoryMapping: ({ workspaceId, repoKey, target }) =>
            document
              .update((current) => {
                const existingWorkspace =
                  current.mappingsByWorkspace[workspaceId] ?? {};

                const nextWorkspace =
                  target === null
                    ? Object.fromEntries(
                        Object.entries(existingWorkspace).filter(
                          ([key]) => key !== repoKey
                        )
                      )
                    : { ...existingWorkspace, [repoKey]: target };

                return {
                  ...current,
                  mappingsByWorkspace: {
                    ...current.mappingsByWorkspace,
                    [workspaceId]: nextWorkspace,
                  },
                };
              })
              .pipe(Effect.asVoid),
          recordConfirmedSpend: ({
            workspaceId,
            workspaceDay,
            repoKey,
            provider,
            eventIds,
            spendId,
          }) =>
            document
              .update((current) => {
                const existing =
                  current.confirmationsByWorkspace[workspaceId] ?? [];

                const alreadyStored = existing.some(
                  (entry) => entry.spendId === spendId
                );

                if (alreadyStored) {
                  return current;
                }

                return {
                  ...current,
                  confirmationsByWorkspace: {
                    ...current.confirmationsByWorkspace,
                    [workspaceId]: [
                      ...existing,
                      {
                        workspaceDay,
                        repoKey,
                        provider,
                        spendId,
                        eventIds: [...eventIds],
                      },
                    ],
                  },
                };
              })
              .pipe(Effect.asVoid),
          releaseConfirmedSpend: ({ workspaceId, spendId }) =>
            document
              .update((current) => {
                const existing =
                  current.confirmationsByWorkspace[workspaceId] ?? [];

                const next = existing.filter(
                  (entry) => entry.spendId !== spendId
                );

                if (next.length === existing.length) {
                  return current;
                }

                return {
                  ...current,
                  confirmationsByWorkspace: {
                    ...current.confirmationsByWorkspace,
                    [workspaceId]: next,
                  },
                };
              })
              .pipe(Effect.asVoid),
        });
      })
    );
}

export function workspaceMappingsFromState(
  state: AgentActivityStoreState,
  workspaceId: WorkspaceId
) {
  const mappings = state.mappingsByWorkspace[workspaceId] ?? {};

  return Object.entries(mappings).map(([repoKey, target]) => ({
    repoKey,
    target,
  }));
}
