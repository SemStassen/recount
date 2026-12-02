import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { Predicate } from "effect";
import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

export interface Owner {
  readonly kind: string;
  readonly name: string;
  readonly file: string;
}

export function owner(filename: string): Owner | undefined {
  const parts = filename.replaceAll("\\", "/").split("/");

  const index = parts.findIndex(
    (part) => part === "packages" || part === "apps"
  );

  const kind = parts[index];
  const name = parts[index + 1];

  if (index === -1 || kind === undefined || name === undefined) {
    return undefined;
  }

  return { kind, name, file: parts.slice(index + 2).join("/") };
}

// A capability has the same name in domain and in runtime-server, for example `client`.
export function capability(source: Owner | undefined): string | undefined {
  if (source?.name === "domain") {
    return /^src\/(?<capability>[^/]+)\//u.exec(source.file)?.groups
      ?.capability;
  }

  if (source?.name === "runtime-server") {
    return /^src\/capabilities\/(?<capability>[^/]+)\//u.exec(source.file)
      ?.groups?.capability;
  }

  return undefined;
}

const applications = new Set(
  readdirSync(new URL("../../../../apps", import.meta.url))
);

export function importedFile(filename: string, specifier: string): string {
  if (specifier.startsWith(".")) {
    return path.resolve(path.dirname(filename), specifier);
  }

  const current = owner(filename);

  if (specifier.startsWith("#") && current !== undefined) {
    const relative = specifier.slice(1);

    const isDomainModule = current.name === "domain" && !relative.includes("/");
    const file = isDomainModule ? `${relative}/index.ts` : relative;

    return `/${current.kind}/${current.name}/src/${file}`;
  }

  if (specifier.startsWith("@recount/")) {
    const [name, ...parts] = specifier.slice("@recount/".length).split("/");
    const relative = parts.join("/");

    const isApplication = name !== undefined && applications.has(name);

    return `/${isApplication ? "apps" : "packages"}/${name}/src/${relative}`;
  }

  return specifier;
}

const testFile = /(?:^|\/)tests\/|\.test\.[cm]?[jt]sx?$/u;

/** A Command registry in `domain/src/command/`, such as `sync-command.ts`, gathers every capability's module of the same name, such as `sync-commands.ts`. */
function commandModuleOfRegistry(source: Owner): string | undefined {
  if (source.name !== "domain" || capability(source) !== "command") {
    return undefined;
  }

  return `${path.basename(source.file, ".ts")}s`;
}

function crossesPrivateCapability(
  source: Owner,
  target: Owner | undefined,
  specifier: string
): boolean {
  if (
    target === undefined ||
    target.name !== source.name ||
    (source.name !== "domain" && source.name !== "runtime-server")
  ) {
    return false;
  }

  const sourceCapability = capability(source);
  const targetCapability = capability(target);

  const isDomainOperationsCaller =
    source.name === "domain" &&
    (/\/(?:operations|.*-operations)\.ts$/u.test(source.file) ||
      testFile.test(source.file));

  const registeredCommandModule = commandModuleOfRegistry(source);

  const publicImport = specifier.startsWith("@recount/")
    ? /^@recount\/(?:domain|runtime-server)\/[^/]+(?:\/(?:operations|ports|adapters))?$/u.test(
        specifier
      )
    : /(?:^|\/)(?:index|ports|adapters)(?:\.ts)?$/u.test(target.file) ||
      (isDomainOperationsCaller &&
        /(?:^|\/)operations(?:\.ts)?$/u.test(target.file)) ||
      (registeredCommandModule !== undefined &&
        path.basename(target.file, ".ts") === registeredCommandModule) ||
      /^#capabilities\/[^/]+(?:\/adapters)?$/u.test(specifier);

  return (
    sourceCapability !== undefined &&
    targetCapability !== undefined &&
    sourceCapability !== targetCapability &&
    !publicImport
  );
}

// The cross-area imports app-ui allows: area -> the areas it may import.
const appUiAreaImports = new Map([
  [
    "command-menu",
    ["activity", "auth", "client", "project", "spend", "support", "workspace"],
  ],
  ["project", ["spend"]],
  ["settings", ["auth", "workspace"]],
  ["reports", ["project"]],
  ["developer-tools", ["time-entry"]],
]);

export const appUiRpcSeam = new Set([
  "src/runtime/atom-rpc-client.ts",
  "src/runtime/protocol-http-layer.ts",
  "src/atoms/rpc.ts",
  "src/atoms/reactivity-keys.ts",
  "src/atoms/with-revalidation.ts",
]);

// Outside command/, callers write through CommandClient / mutateWorkspace; only runtime.ts wires command/ internals.
const appUiCommandDoors = new Set(["src/command/command-client.ts"]);

function appUiArea(
  file: string
): { readonly area: string; readonly rest: string } | undefined {
  const match = /^src\/features\/(?<area>[^/]+)\/(?<rest>.+)$/u.exec(file);
  const area = match?.groups?.area;
  const rest = match?.groups?.rest;

  if (area === undefined || rest === undefined) {
    return undefined;
  }

  return { area, rest };
}

function isAppUiUtils(file: string): boolean {
  return file.startsWith("src/utils/");
}

/** app-ui's utils/ holds helpers that would work unchanged in any app. */
function appUiUtilsViolation(
  source: Owner,
  target: Owner | undefined
): string | undefined {
  if (
    source.name !== "app-ui" ||
    !isAppUiUtils(source.file) ||
    target === undefined ||
    (target.name === "app-ui" && isAppUiUtils(target.file))
  ) {
    return undefined;
  }

  return "utils/ imports nothing from Recount. Code that needs Recount types goes in lib/.";
}

type AppUiArea = ReturnType<typeof appUiArea>;

function appUiAreaEdgeViolation(
  sourceArea: AppUiArea,
  targetArea: AppUiArea
): string | undefined {
  if (
    sourceArea === undefined ||
    targetArea === undefined ||
    sourceArea.area === targetArea.area
  ) {
    return undefined;
  }

  if (
    appUiAreaImports.get(sourceArea.area)?.includes(targetArea.area) !== true
  ) {
    return `${sourceArea.area} does not import ${targetArea.area}. Add the edge to appUiAreaImports in tools/oxlint/recount/rules/import-ownership.ts if it belongs.`;
  }

  if (targetArea.rest.includes("/")) {
    return "Import another area only from its top level, never from its subfolders.";
  }

  return undefined;
}

function appUiBoundaryViolation(
  source: Owner,
  target: Owner
): string | undefined {
  if (target.file === "src/env.ts" && !source.file.startsWith("src/runtime/")) {
    return "Only runtime/ reads env.ts. Take the value from a runtime service or hook.";
  }

  if (
    appUiRpcSeam.has(target.file) &&
    !/^src\/(?:atoms|command|runtime)\//u.test(source.file)
  ) {
    return "Only atoms/, command/ and runtime/ reach the RPC client and reactivity keys. Read data through an atom.";
  }

  if (
    target.file.startsWith("src/command/") &&
    !source.file.startsWith("src/command/") &&
    source.file !== "src/runtime/runtime.ts" &&
    !appUiCommandDoors.has(target.file)
  ) {
    return "Outside command/, write through mutateWorkspace or CommandClient. Only runtime.ts wires the outbox and the Command RPC client.";
  }

  return undefined;
}

/** The folder rules of packages/app-ui/AGENTS.md that a machine can check. */
function appUiFolderViolation(
  source: Owner,
  target: Owner | undefined
): string | undefined {
  if (
    source.name !== "app-ui" ||
    target?.name !== "app-ui" ||
    !source.file.startsWith("src/")
  ) {
    return undefined;
  }

  const sourceArea = appUiArea(source.file);
  const targetArea = appUiArea(target.file);
  const isRoute = source.file.startsWith("src/routes/");

  if (
    sourceArea !== undefined &&
    /(?:^|\/)(?:components|hooks|utils)\/|(?:^|\/)index\.tsx?$/u.test(
      sourceArea.rest
    )
  ) {
    return "A feature has no kind folders (components/, hooks/, utils/) and no index barrels. Name the file for what it is.";
  }

  if (target.file.startsWith("src/routes/") && !isRoute) {
    return "Only routes import routes.";
  }

  if (
    source.file.startsWith("src/runtime/") &&
    target.file.startsWith("src/components/")
  ) {
    return "runtime/ imports components/, so the services every run uses depend on React views. Fix: keep the state in an atom in runtime/, such as `confirmationDialogAtom`, and let the component in components/ read it.";
  }

  if (targetArea !== undefined && sourceArea === undefined && !isRoute) {
    return "Shared folders do not import features. Move the code to the lowest folder that holds all its users.";
  }

  return (
    appUiAreaEdgeViolation(sourceArea, targetArea) ??
    appUiBoundaryViolation(source, target)
  );
}

const appUiSealedNames = new Map([
  ["effect/reactivity", new Set(["Atom", "AsyncResult", "AtomRegistry"])],
  ["src/runtime/runtime.ts", new Set(["appRuntime"])],
  ["src/atoms/app-atom-registry.ts", new Set(["appAtomRegistry"])],
]);

// The files that reached past the seam when it was sealed. Remove a file once it no longer does;
// never add one.
export const appUiSealedSeamAllowlist = new Set([
  "src/features/reports/reports-page.tsx",
  "src/features/settings/recorded-activity/capture-controls.tsx",
  "src/features/settings/recorded-activity/daily-review-settings-section.tsx",
  "src/features/settings/recorded-activity/use-capture-controls.ts",
  "src/features/time-entry/time-entries-page.tsx",
  "src/features/time-entry/work-suggestions/work-suggestions-controls.tsx",
  "src/features/time-entry/work-suggestions/work-suggestions-lane.tsx",
  "src/features/workspace-invitation/accept-workspace-invitation-page.tsx",
  "src/lib/require-workspace-permission.ts",
]);

function mayReachAtomSeam(file: string): boolean {
  return (
    /^src\/(?:action|atoms|command|runtime|hooks|routes)\//u.test(file) ||
    /^src\/features\/.+-(?:state|query)\.ts$/u.test(file) ||
    file === "src/main.tsx" ||
    file === "src/components/query-result.tsx" ||
    appUiSealedSeamAllowlist.has(file)
  );
}

/** The sealed name an import brings in, if any. */
export function appUiSealedImport(
  filename: string,
  specifier: string,
  names: ReadonlyArray<string>
): string | undefined {
  const target = owner(importedFile(filename, specifier));

  const sealed = appUiSealedNames.get(
    target?.name === "app-ui" ? target.file : specifier
  );

  return names.find((name) => sealed?.has(name) === true);
}

/** Components read atoms through hooks, and run Effects as actions, form submits or with useWorkspaceRunner / useUserRunner. */
function appUiSealedSeamViolation(
  filename: string,
  specifier: string,
  names: ReadonlyArray<string>
): string | undefined {
  const source = owner(filename);

  if (
    source?.name !== "app-ui" ||
    !source.file.startsWith("src/") ||
    mayReachAtomSeam(source.file)
  ) {
    return undefined;
  }

  const name = appUiSealedImport(filename, specifier, names);

  if (name === undefined) {
    return undefined;
  }

  return `${name} stays behind atoms/, hooks/ and *-state.ts or *-query.ts files. Read results with the hooks, define atoms in a state or query file, and run Effects as an action, a form submit or through useWorkspaceRunner / useUserRunner.`;
}

const serverEdge = /^src\/(?:http|rpc|public|mcp)\//u;

/** Below its edge folders, runtime-server stays transport-free, so every door reaches the same Operations. */
function serverEdgeViolation(
  source: Owner,
  target: Owner | undefined,
  specifier: string
): string | undefined {
  if (
    source.name === "runtime-server" &&
    source.file.startsWith("src/rpc/") &&
    !source.file.startsWith("src/rpc/middleware/") &&
    /^effect\/http-api(?:\/|$)/u.test(specifier)
  ) {
    return "RPC handlers return domain errors unchanged. Only src/rpc/middleware/ and src/http/ use effect/http-api.";
  }

  if (
    source.name !== "runtime-server" ||
    !source.file.startsWith("src/") ||
    serverEdge.test(source.file)
  ) {
    return undefined;
  }

  if (
    target?.name === "protocol" ||
    /^effect\/(?:rpc|http-api)(?:\/|$)/u.test(specifier) ||
    (target?.name === "runtime-server" && serverEdge.test(target.file))
  ) {
    return "Only runtime-server's edge folders (src/http, src/rpc, src/public, src/mcp) speak a transport. Code below them takes and returns domain values.";
  }

  return undefined;
}

/** Below the edge, effect/http serves outbound clients only. A deep import is judged by its module name. */
function serverEdgeHttpViolation(
  filename: string,
  specifier: string,
  importedNames: ReadonlyArray<string>
): string | undefined {
  const source = owner(filename);
  const httpImport = /^effect\/http(?:\/(?<module>[^/]+))?$/u.exec(specifier);

  if (
    httpImport === null ||
    source?.name !== "runtime-server" ||
    !source.file.startsWith("src/") ||
    serverEdge.test(source.file)
  ) {
    return undefined;
  }

  const module = httpImport.groups?.module;
  const names = module === undefined ? importedNames : [module];

  const serverName = names.find(
    (name) => !/^(?:HttpClient|FetchHttpClient)/u.test(name)
  );

  if (serverName !== undefined) {
    return `${serverName} serves requests, which only runtime-server's edge folders do. Below them, effect/http provides outbound clients.`;
  }

  return undefined;
}

/** The entry that runs Commands: the dispatchers, the execution layers that build them, domain's `SyncCommandOperations`, and tests. */
function isCommandEntry(source: Owner): boolean {
  return (
    testFile.test(source.file) ||
    (source.name === "runtime-server" &&
      /^src\/(?:command|execution)\//u.test(source.file)) ||
    (source.name === "domain" && capability(source) === "command")
  );
}

// Only these open a transaction with the kernel `Transaction`: `WorkspaceTransaction`, and the two
// Operations that run for a User and lock a Workspace they create or admit that User to.
const transactionOpeners = new Set([
  "src/execution/workspace-transaction.ts",
  "src/capabilities/workspace/workspace-creation-operations.ts",
  "src/capabilities/workspace-invitation/workspace-invitation-recipient-operations.ts",
]);

function transactionViolation(
  source: Owner,
  specifier: string,
  importedNames: ReadonlyArray<string>
): string | undefined {
  if (
    specifier !== "@recount/kernel" ||
    !importedNames.includes("Transaction") ||
    (source.name !== "domain" && source.name !== "runtime-server") ||
    !source.file.startsWith("src/") ||
    (source.name === "runtime-server" && transactionOpeners.has(source.file))
  ) {
    return undefined;
  }

  return "Send a Workspace write as a Command, so WorkspaceCommandDispatcher opens its WorkspaceTransaction, which checks membership and role under the lock.";
}

const runtimeServerCapabilities = new URL(
  "../../../../packages/runtime-server/src/capabilities/",
  import.meta.url
);

/** The runtime-server services typed `WorkspaceServerOnlyOperationsOf<…>`, read from their source. */
export const commandOperationServices: ReadonlySet<string> = new Set(
  readdirSync(runtimeServerCapabilities, { recursive: true, encoding: "utf-8" })
    .filter((file) => file.endsWith("-operations.ts"))
    .flatMap((file) =>
      [
        ...readFileSync(
          new URL(file, runtimeServerCapabilities),
          "utf-8"
        ).matchAll(
          /class (?<name>\w+Operations) extends Context\.Service<\s*\w+,\s*WorkspaceServerOnlyOperationsOf</gu
        ),
      ].flatMap((match) => match.groups?.name ?? [])
    )
);

/** Operations run only through their dispatcher, so each Command is authorized, locked and deduplicated the same way. */
function operationsViolation(
  filename: string,
  source: Owner,
  specifier: string,
  importedNames: ReadonlyArray<string>
): string | undefined {
  if (isCommandEntry(source)) {
    return undefined;
  }

  const target = owner(importedFile(filename, specifier));

  if (
    target?.name === "domain" &&
    /(?:^|\/)operations(?:\.ts)?$/u.test(target.file)
  ) {
    const domainOperations = importedNames.find((name) =>
      name.endsWith("Operations")
    );

    if (domainOperations !== undefined) {
      return `${domainOperations} runs Commands that a dispatcher looks up by tag. Only src/command/ and the execution layers reach it. Dispatch the Command instead.`;
    }
  }

  const serverOperations = importedNames.find((name) =>
    commandOperationServices.has(name)
  );

  if (
    serverOperations === undefined ||
    target?.name !== "runtime-server" ||
    (capability(source) !== undefined &&
      capability(source) === capability(target))
  ) {
    return undefined;
  }

  return `${serverOperations} runs Commands that a dispatcher looks up by tag. Only its capability, src/command/ and the execution layers reach it. Dispatch the Command instead.`;
}

/** The checks that need the imported names, not only the module. */
export function importedNamesViolation(
  filename: string,
  specifier: string,
  importedNames: ReadonlyArray<string>
): string | undefined {
  const source = owner(filename);

  if (source === undefined) {
    return undefined;
  }

  if (
    source.name === "app-ui" &&
    specifier === "@recount/protocol/rpc" &&
    importedNames.includes("AppRpcs")
  ) {
    return 'App UI imports AppRpcs, which makes the client type against every RPC schema instead of the client/server split. Fix: for example, `import { QueryRpcs } from "@recount/protocol/rpc"` for queries; use ServerOnlyCommandRpcs for Server-only Commands or SyncClientRpcs for sync/push.';
  }

  if (
    source.name === "app-ui" &&
    source.file.startsWith("src/") &&
    source.file !== "src/components/app-dialog-content.tsx" &&
    specifier === "@recount/ui/dialog" &&
    importedNames.includes("DialogContent")
  ) {
    return 'App UI imports DialogContent directly from "@recount/ui/dialog", which bypasses global shortcut suspension while the dialog is open. Fix: `import { AppDialogContent } from "#components/app-dialog-content.tsx"`.';
  }

  if (
    source.name === "app-ui" &&
    source.file.startsWith("src/") &&
    source.file !== "src/action/run-action.ts" &&
    owner(importedFile(filename, specifier))?.file ===
      "src/runtime/confirmation.ts" &&
    importedNames.includes("askConfirmation")
  ) {
    return "App UI imports askConfirmation outside the action runner, so a run can ask a question that no surface knows about and that the runner cannot hold open while the write runs. Fix: declare the question on the action, `confirmation: (project) => ({ title, description, confirmLabel })`, and let `runAction` ask it.";
  }

  return (
    appUiSealedSeamViolation(filename, specifier, importedNames) ??
    serverEdgeHttpViolation(filename, specifier, importedNames) ??
    transactionViolation(source, specifier, importedNames) ??
    operationsViolation(filename, source, specifier, importedNames)
  );
}

/** The packages each workspace in packages/ and apps/ imports. An edge that is not listed here does not exist. */
export const workspaceImports = new Map<string, ReadonlyArray<string>>(
  Object.entries({
    kernel: [],
    ui: [],
    domain: ["kernel"],
    db: ["kernel"],
    "notifications-shared": ["kernel"],
    protocol: ["kernel", "domain"],
    deployment: ["db", "notifications-shared"],
    "runtime-server": [
      "kernel",
      "domain",
      "db",
      "notifications-shared",
      "protocol",
    ],
    "app-ui": ["kernel", "domain", "protocol", "ui"],
    api: ["notifications-shared", "runtime-server", "deployment"],
    notifications: ["kernel", "notifications-shared", "deployment"],
    web: ["app-ui", "deployment"],
    desktop: ["kernel", "app-ui", "deployment"],
    landing: ["kernel", "ui", "deployment"],
  })
);

/** Checks ownership for literal imports, including relative and package-alias imports. */
// oxlint-disable-next-line eslint/complexity -- A flat list of independent checks; each branch only returns its reason.
export function importOwnershipViolation(
  filename: string,
  specifier: string
): string | undefined {
  const source = owner(filename);

  if (source === undefined) {
    return undefined;
  }

  const targetPath = importedFile(filename, specifier);
  const target = owner(targetPath);

  if (
    specifier.startsWith(".") &&
    target === undefined &&
    /(?:^|\/)stacks(?:\/|$)/u.test(targetPath.replaceAll("\\", "/"))
  ) {
    return "Packages and apps do not import stacks. Stacks sit above apps and compose them.";
  }

  if (source.kind === "packages" && target?.kind === "apps") {
    return "Packages depend on shared contracts, not application implementations.";
  }

  if (
    source.kind === "apps" &&
    target?.kind === "apps" &&
    target.name !== source.name
  ) {
    return "Apps do not import each other. Declarations that several apps share, such as Worker tags, live in @recount/deployment.";
  }

  if (
    target?.kind === "packages" &&
    target.name !== source.name &&
    workspaceImports.get(source.name)?.includes(target.name) !== true
  ) {
    return `${source.name} does not import ${target.name}. The edges are listed in workspaceImports in tools/oxlint/recount/rules/import-ownership.ts.`;
  }

  const isTestSource = testFile.test(source.file);

  if (!isTestSource && testFile.test(targetPath)) {
    return "Production modules cannot import test support.";
  }

  // The preview database seed in stacks/ is outside packages and apps, so it is not checked here.
  const seedOrFixture = /(?:^|\/)(?:seed|fixtures)\//u;

  if (
    target !== undefined &&
    seedOrFixture.test(targetPath) &&
    !isTestSource &&
    !seedOrFixture.test(source.file)
  ) {
    return "Only tests, seeds, and fixtures import seeds and fixtures.";
  }

  if (source.name === "domain") {
    const allowed = target
      ? target.kind === "packages" &&
        (target.name === "domain" || target.name === "kernel")
      : specifier === "effect" ||
        specifier.startsWith("effect/") ||
        (isTestSource && specifier === "@effect/vitest");

    if (!allowed) {
      return "Domain modules depend only on domain, kernel, and Effect.";
    }

    if (/^effect\/(?:rpc|http)/u.test(specifier)) {
      return "Domain stays transport-free: RPC and HTTP belong to protocol and apps.";
    }
  }

  // The Command registries sit above the capabilities that they combine.
  if (
    !isTestSource &&
    source.name === "domain" &&
    target?.name === "domain" &&
    capability(target) === "command" &&
    capability(source) !== "command"
  ) {
    return "Capabilities do not import the Command registries.";
  }

  if (
    source.name === "protocol" &&
    target?.name === "domain" &&
    !/^@recount\/domain\/[^/]+$/u.test(specifier)
  ) {
    return "Protocol builds its contracts from domain schemas through a capability's entry point, never its operations, ports or fixtures.";
  }

  if (
    source.name === "protocol" &&
    source.file.startsWith("src/rpc/") &&
    source.file !== "src/rpc/middleware.ts" &&
    /^effect\/http-api(?:\/|$)/u.test(specifier)
  ) {
    return "RPC contracts declare domain and kernel errors. Only src/rpc/middleware.ts uses effect/http-api.";
  }

  if (
    (source.name === "app-ui" || source.name === "ui") &&
    (source.file.startsWith("src/") || source.file.startsWith("tests/")) &&
    (target?.name === "runtime-server" ||
      target?.name === "db" ||
      (target?.name === "domain" &&
        !/^@recount\/domain\/(?:fixtures\/)?[^/]+$/u.test(specifier)) ||
      /^(?:node:|electron(?:\/|$)|alchemy(?:\/|$)|@alchemy\.run\/|@linear\/sdk(?:\/|$)|pg$)/u.test(
        specifier
      ))
  ) {
    return "Browser UI depends on browser-safe contracts, not server operations, ports or host implementations.";
  }

  if (
    path.basename(targetPath, ".ts") === "workspace-transaction" &&
    target?.name === "runtime-server" &&
    !(
      source.name === "runtime-server" &&
      /^src\/(?:command|execution)\//u.test(source.file)
    )
  ) {
    return "Only WorkspaceCommandDispatcher opens a Workspace transaction. Send the write as a Command.";
  }

  const serverEdgeReason = serverEdgeViolation(source, target, specifier);

  if (serverEdgeReason !== undefined) {
    return serverEdgeReason;
  }

  const appUiReason =
    appUiUtilsViolation(source, target) ?? appUiFolderViolation(source, target);

  if (appUiReason !== undefined) {
    return appUiReason;
  }

  if (crossesPrivateCapability(source, target, specifier)) {
    return "Cross-capability imports use the owning capability's public entry point, ports, or adapters.";
  }

  // One spelling per entry point: another capability is reached through its alias. Tests reach
  // capability internals on purpose.
  if (
    !isTestSource &&
    specifier.startsWith(".") &&
    source.file.startsWith("src/") &&
    target?.name === source.name &&
    (source.name === "domain" || source.name === "runtime-server") &&
    capability(target) !== undefined &&
    capability(target) !== capability(source)
  ) {
    return "Import another capability through its alias, such as `#client` or `#capabilities/client/adapters`, not a relative path.";
  }

  return undefined;
}

export const importOwnershipRule = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Enforce package and capability ownership." },
    schema: [],
    messages: { ownership: "{{reason}}" },
  },
  createOnce(context) {
    function checkNames(
      source: ESTree.StringLiteral,
      names: ReadonlyArray<string>
    ): void {
      const reason = importedNamesViolation(
        context.filename,
        source.value,
        names
      );

      if (reason !== undefined) {
        context.report({
          node: source,
          messageId: "ownership",
          data: { reason },
        });
      }
    }

    function check(node: ESTree.Node): void {
      if (node.type !== "Literal" || !Predicate.isString(node.value)) {
        return;
      }

      const reason = importOwnershipViolation(context.filename, node.value);

      if (reason !== undefined) {
        context.report({ node, messageId: "ownership", data: { reason } });
      }
    }

    return {
      ImportDeclaration: (node) => {
        check(node.source);
        checkNames(
          node.source,
          node.specifiers.map((specifier) => {
            if (
              specifier.type === "ImportSpecifier" &&
              specifier.imported.type === "Identifier"
            ) {
              return specifier.imported.name;
            }

            return specifier.local.name;
          })
        );
      },
      ExportNamedDeclaration: (node) => {
        if (node.source !== null) {
          check(node.source);
          checkNames(
            node.source,
            node.specifiers.map((specifier) => {
              if (specifier.local.type === "Identifier") {
                return specifier.local.name;
              }

              return specifier.local.value;
            })
          );
        }
      },
      ExportAllDeclaration: (node) => {
        check(node.source);
      },
      ImportExpression: (node) => {
        check(node.source);
      },
      TSImportType: (node) => {
        check(node.source);
      },
      TSExternalModuleReference: (node) => {
        check(node.expression);
      },
    };
  },
});
