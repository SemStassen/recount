# Naming Recount's runtime-server application seam

## Question and verdict

Should the public runtime-server modules remain `ProjectsFlows` and `TimeTrackingFlows` because they orchestrate use cases today and may become durable workflows later?

**Recommendation: keep the abstraction, but call the modules `ProjectsOperations` and `TimeTrackingOperations`. Reserve `Workflow` for an execution model with durable steps, persisted progress, retries, suspension, or compensation.**

The current seam is valuable: protocol adapters invoke capability-scoped methods, while one deep module concentrates trusted Workspace scope, authorization, transaction ownership, and calls into command Facades. That is application-operation orchestration, regardless of whether its implementation is one transaction today or starts a durable workflow later.

`Flow` is not technically wrong in ordinary English. It is nevertheless a weak code name here because it does not tell callers what the module provides, and the Medusa inspiration gives it a stronger meaning than Recount currently implements.

## What Recount has today

Both operation modules execute a request to completion in one Effect:

1. yield `WorkspaceContext`;
2. derive trusted scope;
3. decode a Command;
4. authorize;
5. open one database transaction; and
6. invoke the capability command Facade.

See [`projects.ts`](../../packages/runtime-server/src/operations/projects.ts) and [`time-tracking.ts`](../../packages/runtime-server/src/operations/time-tracking.ts).

ADR-0002 deliberately calls these transport-neutral **application flows** and chooses Transaction Scripts for simple workflows. It also explicitly defers durable queueing, restart recovery, and command receipts ([ADR-0002](../adr/0002-share-operation-workflows-through-narrow-transaction-seams.md)). The architecture is therefore already clear; only the exported code name overstates the relationship to a workflow engine.

This seam matches the established application-layer pattern: application operations coordinate domain modules and repositories, own transactions and authorization, and do not contain the domain decisions themselves. Microsoft's DDD guidance describes application services in those terms, while Fowler's Service Layer defines the application's client-facing operations and coordinates the response to each operation ([Microsoft](https://learn.microsoft.com/en-ca/azure/architecture/microservices/model/tactical-ddd), [Fowler](https://martinfowler.com/eaaCatalog/serviceLayer.html)).

## What the reference projects imply

### Medusa

Medusa's `core-flows` are actual workflow-engine programs, not merely ordinary request orchestration. A core flow is constructed with `createWorkflow`, made of named steps, and can compose another workflow with `runAsStep`; for example, `createPaymentSessionsWorkflow` does exactly that ([source](https://github.com/medusajs/medusa/blob/develop/packages/core/core-flows/src/payment-collection/workflows/create-payment-session.ts)).

Medusa documents workflows as an internal representation of steps with progress tracking, rollback/compensation, and asynchronous long actions. Its built-in durable execution engine coordinates work across systems ([workflow documentation](https://docs.medusajs.com/learn/fundamentals/workflows)). Long-running workflows may continue in the background, wait for external completion, and retry after long intervals ([long-running workflows](https://docs.medusajs.com/learn/fundamentals/workflows/long-running-workflow)).

Copying the `core-flows` name without those semantics makes the analogy less accurate, not more future-proof.

### Hazel

Hazel sharply reserves `Workflow` for Effect's durable workflow machinery. Its message-notification workflow imports `effect/unstable/workflow`, declares a `Workflow.make`, and defines an idempotency key ([declaration](https://github.com/HazelChat/hazel/blob/main/packages/domain/src/cluster/workflows/message-notification-workflow.ts#L1-L24)). The runtime supplies a workflow Layer and implements work as Activities ([implementation](https://github.com/HazelChat/hazel/blob/main/apps/cluster/src/workflows/message-notification-handler.ts#L57-L75)). Ordinary synchronous request orchestration remains under capability RPC handlers such as `ChannelRpcLive` ([handler](https://github.com/HazelChat/hazel/blob/main/apps/backend/src/rpc/handlers/channels.ts)). Hazel therefore supports reserving the workflow vocabulary for a real durable execution seam.

### Executor

Executor calls transport adapters `Handlers`, composes them as `CoreHandlers`, and delegates execution requests to `ExecutionEngineService` ([execution handlers](https://github.com/UsefulSoftwareCo/executor/blob/main/packages/core/api/src/handlers/executions.ts#L179-L205), [handler composition](https://github.com/UsefulSoftwareCo/executor/blob/main/packages/core/api/src/handlers/index.ts#L21-L30)). The deeper interface uses semantic verbs such as `execute`, `executeWithPause`, and `resume` ([engine](https://github.com/UsefulSoftwareCo/executor/blob/main/packages/core/execution/src/engine.ts)). The names describe the current capability and interface rather than a hypothetical future mechanism.

### OpenCode

On the configured `beta` branch, OpenCode names HTTP transport functions `sessionHandlers`; prompt and command handlers obtain `SessionPrompt.Service` and delegate to its semantic methods ([handlers](https://github.com/anomalyco/opencode/blob/beta/packages/opencode/src/server/routes/instance/httpapi/handlers/session.ts#L48-L64), [delegation](https://github.com/anomalyco/opencode/blob/beta/packages/opencode/src/server/routes/instance/httpapi/handlers/session.ts#L295-L338)). The deeper capability module exposes `prompt`, `loop`, `shell`, and `command`, not generic flow or workflow entry points ([capability module](https://github.com/anomalyco/opencode/blob/beta/packages/opencode/src/session/prompt.ts#L1343-L1489)).

The common lesson is to name a module after its stable caller-facing responsibility, not its possible future machinery.

## Why future durability should not control today's name

A synchronous transaction script does not become durable merely by moving the same function into a workflow engine. Durable execution introduces observable semantics:

- persisted checkpoints and execution identity;
- replay and deterministic orchestration;
- retry and idempotency rules;
- suspension and external signals;
- step-level history and failure handling; and often
- an asynchronous receipt/status interface instead of an immediate result.

AWS's durable-execution specification, for example, defines durability through checkpointing, replay, suspension, recovery, and deterministic operation ordering ([key concepts](https://docs.aws.amazon.com/durable-execution/getting-started/key-concepts/)). Those constraints are absent from Recount's current modules and explicitly deferred by ADR-0002.

If an operation later needs durability, preserve the public capability operation where its result semantics still fit and put the durable workflow behind it. If invocation becomes asynchronous, add a deliberately different operation such as `startImport` returning a receipt; do not silently change a synchronous method's contract.

## Proposed naming

```text
RPC / HTTP / CLI adapter
  -> ProjectsOperations | TimeTrackingOperations
    -> ProjectCommands | TimeTrackingCommands
```

- **Module:** `ProjectsOperations`, `TimeTrackingOperations`
- **Interface:** explicit use-case methods such as `createProject` and `startTimer`
- **Future durable module:** a specifically named workflow such as `InvoiceGenerationWorkflow`, introduced only when durable semantics exist

`Operations` scales better than `Flows`: it describes the stable interface without dictating whether an operation is implemented as one transaction, cross-capability orchestration, an outbox write, or a durable-workflow start. The protocol adapters still map one-for-one to these methods.

The documentation may continue using the generic phrase “application flow” in prose. The recommendation is specifically about the exported module names and the `core-flows/` directory, which should become an application-operations location when the refactor is implemented.
