import { readdirSync } from "node:fs";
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

    const file =
      name === "runtime-server" ? `capabilities/${relative}` : relative;

    const isApplication = name !== undefined && applications.has(name);

    return `/${isApplication ? "apps" : "packages"}/${name}/src/${file}`;
  }

  return specifier;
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

  const publicImport = specifier.startsWith("@recount/")
    ? /^@recount\/(?:domain|runtime-server)\/[^/]+(?:\/(?:ports|adapters))?$/u.test(
        specifier
      )
    : /(?:^|\/)(?:index|ports|adapters)(?:\.ts)?$/u.test(target.file) ||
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
  ["command-menu", ["activity", "client", "project", "spend"]],
  ["project", ["spend"]],
  ["settings", ["auth"]],
  ["reports", ["project"]],
  ["developer-tools", ["time-entry"]],
]);

export const appUiRpcSeam = new Set([
  "src/runtime/app-rpc-client.ts",
  "src/atoms/rpc.ts",
  "src/atoms/workspace-rpc.ts",
  "src/atoms/reactivity-keys.ts",
  "src/atoms/with-revalidation.ts",
]);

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

  if (targetArea !== undefined && sourceArea === undefined && !isRoute) {
    return "Shared folders do not import features. Move the code to the lowest folder that holds all its users.";
  }

  const edgeReason = appUiAreaEdgeViolation(sourceArea, targetArea);

  if (edgeReason !== undefined) {
    return edgeReason;
  }

  if (
    target.file === "src/hooks/use-run-action.ts" &&
    !/^src\/(?:components\/action-|features\/command-menu\/)/u.test(source.file)
  ) {
    return "Run an action through ActionButton, ActionMenu or ActionMenuItems, which check it, run it and show its pending state.";
  }

  if (target.file === "src/env.ts" && !source.file.startsWith("src/runtime/")) {
    return "Only runtime/ reads env.ts. Take the value from a runtime service or hook.";
  }

  if (
    appUiRpcSeam.has(target.file) &&
    !/^src\/(?:atoms|sync|runtime)\//u.test(source.file)
  ) {
    return "Only atoms/, sync/ and runtime/ reach the RPC client and reactivity keys. Read data through an atom.";
  }

  return undefined;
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
    /^src\/(?:atoms|sync|runtime|hooks|routes)\//u.test(file) ||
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

/** Components read atoms through hooks, and run Effects as actions, form submits or with useRunEffect. */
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

  return `${name} stays behind atoms/, hooks/ and *-state.ts or *-query.ts files. Read results with the hooks, define atoms in a state or query file, and run Effects as an action, a form submit or through useRunEffect.`;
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
    "runtime-server": ["kernel", "domain", "db", "notifications-shared"],
    "app-ui": ["kernel", "domain", "protocol", "ui"],
    api: [
      "kernel",
      "domain",
      "db",
      "notifications-shared",
      "protocol",
      "runtime-server",
      "deployment",
    ],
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

  const isTestSource = /(?:^|\/)tests\/|\.test\.[cm]?[jt]sx?$/u.test(
    source.file
  );

  if (
    !isTestSource &&
    /(?:^|\/)tests\/|\.test\.[cm]?[jt]sx?$/u.test(targetPath)
  ) {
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

  // The Sync Command union sits above the capabilities that it combines.
  if (
    source.name === "domain" &&
    target?.name === "domain" &&
    capability(target) === "sync" &&
    capability(source) !== "sync"
  ) {
    return "Capabilities do not import the Sync Command union.";
  }

  if (
    source.name === "protocol" &&
    target?.name === "domain" &&
    !/^@recount\/domain\/[^/]+$/u.test(specifier)
  ) {
    return "Protocol builds its contracts from domain schemas through a capability's entry point, never its ports or fixtures.";
  }

  if (
    (source.name === "app-ui" || source.name === "ui") &&
    (source.file.startsWith("src/") || source.file.startsWith("tests/")) &&
    (target?.name === "runtime-server" ||
      target?.name === "db" ||
      /^(?:node:|electron(?:\/|$)|alchemy(?:\/|$)|@alchemy\.run\/|@linear\/sdk(?:\/|$)|pg$)/u.test(
        specifier
      ))
  ) {
    return "Browser UI depends on browser-safe contracts, not server or host implementations.";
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

        const names = node.specifiers.flatMap((specifier) => {
          if (
            specifier.type !== "ImportSpecifier" ||
            specifier.imported.type !== "Identifier"
          ) {
            return [];
          }

          return [specifier.imported.name];
        });

        const reason = appUiSealedSeamViolation(
          context.filename,
          node.source.value,
          names
        );

        if (reason !== undefined) {
          context.report({
            node: node.source,
            messageId: "ownership",
            data: { reason },
          });
        }
      },
      ExportNamedDeclaration: (node) => {
        if (node.source !== null) {
          check(node.source);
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
