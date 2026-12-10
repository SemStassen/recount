import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, expect, it } from "@effect/vitest";
import { AgentRepoMappingTarget } from "@recount/app-ui/host";
import {
  CalendarDate,
  ProjectId,
  SpendId,
  WorkspaceId,
  generateUuid,
} from "@recount/kernel";
import { DateTime, Effect, FileSystem, Layer, Path } from "effect";

import { desktopIpc } from "../../src/ipc/contracts.ts";
import { AgentActivityService } from "../../src/main/agent-activity/agent-activity-service.ts";
import { AgentActivityStore } from "../../src/main/agent-activity/agent-activity-store.ts";

const makeWorkspaceId = () => WorkspaceId.make(generateUuid());
const makeProjectId = () => ProjectId.make(generateUuid());
const makeSpendId = () => SpendId.make(generateUuid());

const withTestEnvironment = Effect.fnUntraced(
  function* <A, E, R>(
    use: (env: {
      readonly rootDirectory: string;
      readonly claudeProjectsDirectory: string;
      readonly codexSessionsDirectory: string;
      readonly codexArchivedSessionsDirectory: string;
      readonly storeDirectory: string;
      readonly runService: <A2, E2>(
        effect: Effect.Effect<A2, E2, AgentActivityService>
      ) => Effect.Effect<A2, E2>;
    }) => Effect.Effect<A, E, R>
  ) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const rootDirectory = yield* fileSystem.makeTempDirectoryScoped();
    const claudeProjectsDirectory = path.join(rootDirectory, "claude-projects");
    const codexSessionsDirectory = path.join(rootDirectory, "codex-sessions");

    const codexArchivedSessionsDirectory = path.join(
      rootDirectory,
      "codex-archived"
    );

    const storeDirectory = path.join(rootDirectory, "store");

    yield* fileSystem.makeDirectory(claudeProjectsDirectory, {
      recursive: true,
    });
    yield* fileSystem.makeDirectory(codexSessionsDirectory, {
      recursive: true,
    });
    yield* fileSystem.makeDirectory(codexArchivedSessionsDirectory, {
      recursive: true,
    });

    const serviceLayer = AgentActivityService.layer({
      claudeProjectsDirectory,
      codexSessionsDirectory,
      codexArchivedSessionsDirectory,
    }).pipe(
      Layer.provide(AgentActivityStore.layer(storeDirectory)),
      Layer.provide(NodeServices.layer)
    );

    return yield* use({
      rootDirectory,
      claudeProjectsDirectory,
      codexSessionsDirectory,
      codexArchivedSessionsDirectory,
      storeDirectory,
      runService: (effect) => effect.pipe(Effect.provide(serviceLayer)),
    });
  },
  Effect.scoped,
  Effect.provide(NodeServices.layer)
);

describe(AgentActivityService, () => {
  it.live(
    "stays off by default, folds linked worktrees + archived Codex rollouts, protects privacy on disk and IPC, and computes complete cross-timezone Workspace days",
    () =>
      withTestEnvironment(
        ({
          rootDirectory,
          claudeProjectsDirectory,
          codexSessionsDirectory,
          codexArchivedSessionsDirectory,
          storeDirectory,
          runService,
        }) =>
          Effect.gen(function* () {
            const fileSystem = yield* FileSystem.FileSystem;
            const path = yield* Path.Path;

            const mainRepoDir = path.join(rootDirectory, "repos", "recount");
            const mainGitDir = path.join(mainRepoDir, ".git");
            const worktreeGitDir = path.join(mainGitDir, "worktrees", "wt-1");
            const worktreeDir = path.join(rootDirectory, "worktrees", "wt-1");

            yield* fileSystem.makeDirectory(worktreeGitDir, {
              recursive: true,
            });
            yield* fileSystem.makeDirectory(worktreeDir, { recursive: true });
            yield* fileSystem.writeFileString(
              path.join(worktreeGitDir, "commondir"),
              "../..\n"
            );
            yield* fileSystem.writeFileString(
              path.join(worktreeDir, ".git"),
              `gitdir: ${worktreeGitDir}\n`
            );

            // Bare repository worktree layout should keep "bare-app" and never leak parent directory.
            const bareGitDir = path.join(
              rootDirectory,
              "CANARY_OS_USER",
              "bare-app.git"
            );

            const bareWorktreeGitDir = path.join(
              bareGitDir,
              "worktrees",
              "CANARY_BARE_BRANCH"
            );

            const bareWorktreeDir = path.join(
              rootDirectory,
              "CANARY_OS_USER",
              "wt-bare"
            );

            yield* fileSystem.makeDirectory(bareWorktreeGitDir, {
              recursive: true,
            });
            yield* fileSystem.makeDirectory(bareWorktreeDir, {
              recursive: true,
            });
            yield* fileSystem.writeFileString(
              path.join(bareWorktreeGitDir, "commondir"),
              "../..\n"
            );
            yield* fileSystem.writeFileString(
              path.join(bareWorktreeDir, ".git"),
              `gitdir: ${bareWorktreeGitDir}\n`
            );

            const claudeProjectFolder = path.join(
              claudeProjectsDirectory,
              "recount-wt"
            );

            const subagentFolder = path.join(
              claudeProjectFolder,
              "sess-parent",
              "subagents"
            );

            yield* fileSystem.makeDirectory(subagentFolder, {
              recursive: true,
            });

            const parentLogPath = path.join(
              claudeProjectFolder,
              "sess-parent.jsonl"
            );

            // 2026-12-10T02:00:00Z is 2026-12-09 in America/New_York and 2026-12-10 in Europe/Amsterdam.
            yield* fileSystem.writeFileString(
              parentLogPath,
              `${JSON.stringify({
                type: "assistant",
                timestamp: "2026-12-10T02:00:00.000Z",
                sessionId: "raw-claude-session-secret",
                cwd: worktreeDir,
                gitBranch: "CANARY_SECRET_BRANCH",
                message: {
                  id: "msg-parent-1",
                  model: "claude-sonnet-5-5",
                  content: [{ type: "text", text: "CANARY_SECRET_PROMPT" }],
                  usage: {
                    input_tokens: 100_000,
                    cache_read_input_tokens: 200_000,
                    output_tokens: 10_000,
                  },
                },
              })}\n`
            );

            // Both 2026-12-10T15:00:00Z and 2026-12-11T02:00:00Z fall on 2026-12-10 in America/New_York,
            // even though 2026-12-11T02:00:00Z is outside Europe/Amsterdam's 2026-12-10 day.
            yield* fileSystem.writeFileString(
              path.join(subagentFolder, "agent-sub-1.jsonl"),
              [
                JSON.stringify({
                  type: "assistant",
                  timestamp: "2026-12-10T15:00:00.000Z",
                  sessionId: "raw-claude-session-secret",
                  agentId: "sub-1",
                  cwd: mainRepoDir,
                  message: {
                    id: "msg-sub-1",
                    model: "claude-sonnet-5-5",
                    usage: {
                      input_tokens: 50_000,
                      output_tokens: 5000,
                    },
                  },
                }),
                JSON.stringify({
                  type: "assistant",
                  timestamp: "2026-12-11T02:00:00.000Z",
                  sessionId: "raw-claude-session-secret",
                  agentId: "sub-1",
                  cwd: mainRepoDir,
                  message: {
                    id: "msg-sub-2",
                    model: "claude-sonnet-5-5",
                    usage: {
                      input_tokens: 25_000,
                      output_tokens: 2500,
                    },
                  },
                }),
              ].join("\n")
            );

            // Deleted uncached worktrees across Claude/Codex/T3 layouts + live bare repo worktree.
            yield* fileSystem.writeFileString(
              path.join(claudeProjectFolder, "deleted-worktrees.jsonl"),
              [
                JSON.stringify({
                  type: "assistant",
                  timestamp: "2026-12-10T12:00:00.000Z",
                  sessionId: "bare-sess",
                  cwd: bareWorktreeDir,
                  message: {
                    id: "msg-bare-1",
                    model: "claude-sonnet-5-5",
                    usage: { input_tokens: 1000, output_tokens: 100 },
                  },
                }),
                JSON.stringify({
                  type: "assistant",
                  timestamp: "2026-12-10T12:05:00.000Z",
                  sessionId: "deleted-claude-wt",
                  cwd: "/Users/CANARY_USER/repos/alpha/.claude/worktrees/CANARY_BRANCH_CLAUDE",
                  message: {
                    id: "msg-del-1",
                    model: "claude-sonnet-5-5",
                    usage: { input_tokens: 1000, output_tokens: 100 },
                  },
                }),
                JSON.stringify({
                  type: "assistant",
                  timestamp: "2026-12-10T12:10:00.000Z",
                  sessionId: "deleted-codex-wt",
                  cwd: "/Users/CANARY_USER/.codex/worktrees/a1b2/beta",
                  message: {
                    id: "msg-del-2",
                    model: "claude-sonnet-5-5",
                    usage: { input_tokens: 1000, output_tokens: 100 },
                  },
                }),
              ].join("\n")
            );

            // Archived Codex rollout should still be discovered.
            const codexArchivedDayDir = path.join(
              codexArchivedSessionsDirectory,
              "2026",
              "12",
              "10"
            );

            yield* fileSystem.makeDirectory(codexArchivedDayDir, {
              recursive: true,
            });
            yield* fileSystem.writeFileString(
              path.join(codexArchivedDayDir, "rollout-archived.jsonl"),
              [
                JSON.stringify({
                  type: "session_meta",
                  timestamp: "2026-12-10T16:00:00.000Z",
                  payload: { id: "raw-codex-secret", cwd: mainRepoDir },
                }),
                JSON.stringify({
                  type: "token_usage_record",
                  timestamp: "2026-12-10T16:01:00.000Z",
                  payload: {
                    response_id: "resp-codex-1",
                    model: "gpt-6.2-sol",
                    usage: {
                      input_tokens: 100_000,
                      cached_input_tokens: 80_000,
                      output_tokens: 2000,
                      total_tokens: 102_000,
                    },
                  },
                }),
              ].join("\n")
            );

            const workspaceA = makeWorkspaceId();
            const workspaceB = makeWorkspaceId();
            const projectA = makeProjectId();

            const newYorkZone =
              DateTime.zoneMakeNamedUnsafe("America/New_York");

            // 2026-12-10 in Europe/Amsterdam (+01:00): 2026-12-09T23:00Z .. 2026-12-10T23:00Z.
            const amsterdamDayRange = {
              start: DateTime.makeUnsafe("2026-12-09T23:00:00Z"),
              end: DateTime.makeUnsafe("2026-12-10T23:00:00Z"),
            };

            // Disabled by default: both getRangeSummary and listRepositories return empty.
            const disabledSummary = yield* runService(
              Effect.flatMap(AgentActivityService, (agentActivityService) =>
                agentActivityService.getRangeSummary({
                  workspaceId: workspaceA,
                  range: amsterdamDayRange,
                  workspaceTimeZone: newYorkZone,
                  activeSpendIds: null,
                })
              )
            );

            expect(disabledSummary.enabled).toBe(false);
            expect(disabledSummary.sessions).toHaveLength(0);

            const enabledSummary = yield* runService(
              Effect.gen(function* () {
                const agentActivityService = yield* AgentActivityService;
                yield* agentActivityService.setSettings({ enabled: true });

                return yield* agentActivityService.getRangeSummary({
                  workspaceId: workspaceA,
                  range: amsterdamDayRange,
                  workspaceTimeZone: newYorkZone,
                  activeSpendIds: null,
                });
              })
            );

            const repoNames = enabledSummary.repositories
              .map(({ name }) => name)
              .toSorted();

            expect(repoNames).toStrictEqual([
              "alpha",
              "bare-app",
              "beta",
              "recount",
            ]);

            // Cross-timezone completeness: Dec 10 in America/New_York includes BOTH 15:00Z and 02:00Z next day!
            const recountRepo = enabledSummary.repositories.find(
              ({ name }) => name === "recount"
            );

            assert.ok(recountRepo !== undefined);

            const dec10ClaudeCandidate = enabledSummary.spendCandidates.find(
              (candidate) =>
                candidate.repoKey === recountRepo.repoKey &&
                candidate.provider === "claude-code" &&
                candidate.workspaceDay === CalendarDate.make("2026-12-10")
            );

            assert.ok(dec10ClaudeCandidate !== undefined);
            expect(dec10ClaudeCandidate.eventIds).toHaveLength(2);
            expect(dec10ClaudeCandidate.tokens.totalTokens).toBe(82_500);

            // Archived Codex rollout is also included under "recount".
            const dec10CodexCandidate = enabledSummary.spendCandidates.find(
              (candidate) =>
                candidate.repoKey === recountRepo.repoKey &&
                candidate.provider === "codex" &&
                candidate.workspaceDay === CalendarDate.make("2026-12-10")
            );

            assert.ok(dec10CodexCandidate !== undefined);
            expect(dec10CodexCandidate.tokens.totalTokens).toBe(102_000);

            // Privacy check on both IPC reply AND on-disk store JSON.
            const ipcHandler = desktopIpc.agentActivity.getRangeSummary.handle(
              (payload) =>
                runService(
                  Effect.flatMap(AgentActivityService, (agentActivityService) =>
                    agentActivityService.getRangeSummary(payload)
                  )
                )
            );

            const encodedArgs =
              yield* desktopIpc.agentActivity.getRangeSummary.encodeArgs({
                workspaceId: workspaceA,
                range: amsterdamDayRange,
                workspaceTimeZone: newYorkZone,
                activeSpendIds: null,
              });

            const rawReply = yield* ipcHandler(...encodedArgs);
            const serializedReply = JSON.stringify(rawReply);

            for (const canary of [
              "CANARY_SECRET_PROMPT",
              "CANARY_SECRET_BRANCH",
              "CANARY_OS_USER",
              "CANARY_BARE_BRANCH",
              "CANARY_USER",
              "CANARY_BRANCH_CLAUDE",
              "raw-claude-session-secret",
              "raw-codex-secret",
              rootDirectory,
            ]) {
              expect(serializedReply).not.toContain(canary);
            }

            const rawStoreJson = yield* fileSystem.readFileString(
              path.join(storeDirectory, "agent-activity.json")
            );

            expect(rawStoreJson).not.toContain(rootDirectory);
            expect(rawStoreJson).not.toContain("CANARY_BARE_BRANCH");
            expect(rawStoreJson).not.toContain("CANARY_OS_USER");

            // Confirming Spend reserves eventIds; appending a new event later surfaces only the delta;
            // releasing the Spend restores all events.
            const dec9Candidate = enabledSummary.spendCandidates.find(
              (candidate) =>
                candidate.repoKey === recountRepo.repoKey &&
                candidate.provider === "claude-code" &&
                candidate.workspaceDay === CalendarDate.make("2026-12-09")
            );

            assert.ok(dec9Candidate !== undefined);
            const spendId = makeSpendId();

            yield* runService(
              Effect.gen(function* () {
                const agentActivityService = yield* AgentActivityService;
                yield* agentActivityService.setRepositoryMapping({
                  workspaceId: workspaceA,
                  repoKey: recountRepo.repoKey,
                  target: AgentRepoMappingTarget.cases.Project.make({
                    projectId: projectA,
                  }),
                });
                yield* agentActivityService.recordConfirmedSpend({
                  workspaceId: workspaceA,
                  workspaceDay: dec9Candidate.workspaceDay,
                  repoKey: recountRepo.repoKey,
                  provider: "claude-code",
                  eventIds: dec9Candidate.eventIds,
                  spendId,
                });
              })
            );

            // Append a second event on the same Workspace day (2026-12-09 in NY).
            const existingParentContent =
              yield* fileSystem.readFileString(parentLogPath);

            yield* fileSystem.writeFileString(
              parentLogPath,
              `${existingParentContent}${JSON.stringify({
                type: "assistant",
                timestamp: "2026-12-10T03:00:00.000Z",
                sessionId: "raw-claude-session-secret",
                cwd: worktreeDir,
                message: {
                  id: "msg-parent-2",
                  model: "claude-sonnet-5-5",
                  usage: { input_tokens: 10_000, output_tokens: 1000 },
                },
              })}\n`
            );

            const afterAppend = yield* runService(
              Effect.flatMap(AgentActivityService, (agentActivityService) =>
                agentActivityService.getRangeSummary({
                  workspaceId: workspaceA,
                  range: amsterdamDayRange,
                  workspaceTimeZone: newYorkZone,
                  activeSpendIds: [spendId],
                })
              )
            );

            const dec9AfterAppend = afterAppend.spendCandidates.find(
              (candidate) =>
                candidate.repoKey === recountRepo.repoKey &&
                candidate.provider === "claude-code" &&
                candidate.workspaceDay === CalendarDate.make("2026-12-09")
            );

            assert.ok(dec9AfterAppend !== undefined);
            expect(dec9AfterAppend.confirmedEventCount).toBe(1);
            expect(dec9AfterAppend.eventIds).toHaveLength(1);
            expect(dec9AfterAppend.tokens.totalTokens).toBe(11_000);

            // Releasing the Spend (e.g. failed write rollback) restores both events.
            yield* runService(
              Effect.flatMap(AgentActivityService, (agentActivityService) =>
                agentActivityService.releaseConfirmedSpend({
                  workspaceId: workspaceA,
                  spendId,
                })
              )
            );

            const afterRelease = yield* runService(
              Effect.flatMap(AgentActivityService, (agentActivityService) =>
                agentActivityService.getRangeSummary({
                  workspaceId: workspaceA,
                  range: amsterdamDayRange,
                  workspaceTimeZone: newYorkZone,
                  activeSpendIds: [],
                })
              )
            );

            const dec9AfterRelease = afterRelease.spendCandidates.find(
              (candidate) =>
                candidate.repoKey === recountRepo.repoKey &&
                candidate.provider === "claude-code" &&
                candidate.workspaceDay === CalendarDate.make("2026-12-09")
            );

            assert.ok(dec9AfterRelease !== undefined);
            expect(dec9AfterRelease.confirmedEventCount).toBe(0);
            expect(dec9AfterRelease.eventIds).toHaveLength(2);

            // Workspace B sees neither mappings nor confirmations from Workspace A.
            const summaryB = yield* runService(
              Effect.flatMap(AgentActivityService, (agentActivityService) =>
                agentActivityService.getRangeSummary({
                  workspaceId: workspaceB,
                  range: amsterdamDayRange,
                  workspaceTimeZone: newYorkZone,
                  activeSpendIds: [],
                })
              )
            );

            expect(summaryB.mappings).toHaveLength(0);

            // Disabling again hides all repositories from listRepositories across IPC.
            const disabledRepos = yield* runService(
              Effect.gen(function* () {
                const agentActivityService = yield* AgentActivityService;
                yield* agentActivityService.setSettings({ enabled: false });

                return yield* agentActivityService.listRepositories(workspaceA);
              })
            );

            expect(disabledRepos.repositories).toHaveLength(0);
            expect(disabledRepos.mappings).toHaveLength(0);

            // Re-enable and delete the worktree on disk: hashed cwdCache still folds it into "recount".
            yield* fileSystem.remove(worktreeDir, { recursive: true });

            const afterWorktreeDelete = yield* runService(
              Effect.gen(function* () {
                const agentActivityService = yield* AgentActivityService;
                yield* agentActivityService.setSettings({ enabled: true });

                return yield* agentActivityService.getRangeSummary({
                  workspaceId: workspaceA,
                  range: amsterdamDayRange,
                  workspaceTimeZone: newYorkZone,
                  activeSpendIds: null,
                });
              })
            );

            expect(
              afterWorktreeDelete.repositories.some(
                ({ repoKey }) => repoKey === recountRepo.repoKey
              )
            ).toBe(true);
            expect(codexSessionsDirectory.length).toBeGreaterThan(0);
          })
      )
  );
});
