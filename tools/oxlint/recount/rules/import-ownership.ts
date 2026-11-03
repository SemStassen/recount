import { readdirSync } from "node:fs";
import path from "node:path";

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

    const file =
      current.name === "domain" && !relative.includes("/")
        ? `${relative}/index.ts`
        : relative;

    return `/${current.kind}/${current.name}/src/${file}`;
  }

  if (specifier.startsWith("@recount/")) {
    const [name, ...parts] = specifier.slice("@recount/".length).split("/");
    const relative = parts.join("/");

    const file =
      name === "runtime-server" ? `capabilities/${relative}` : relative;

    return `/${name !== undefined && applications.has(name) ? "apps" : "packages"}/${name}/src/${file}`;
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

// One spelling per entry point: another capability is reached through its alias, never a relative path.
function reachesCapabilityRelatively(
  source: Owner,
  target: Owner | undefined,
  specifier: string
): boolean {
  return (
    specifier.startsWith(".") &&
    source.file.startsWith("src/") &&
    target?.name === source.name &&
    (source.name === "domain" || source.name === "runtime-server") &&
    capability(target) !== undefined &&
    capability(target) !== capability(source)
  );
}

function importsServerImplementation(
  source: Owner,
  target: Owner | undefined,
  specifier: string
): boolean {
  return (
    (source.name === "app-ui" || source.name === "ui") &&
    (source.file.startsWith("src/") || source.file.startsWith("tests/")) &&
    (target?.name === "runtime-server" ||
      target?.name === "db" ||
      /^(?:node:|electron(?:\/|$)|alchemy(?:\/|$)|@alchemy\.run\/|@linear\/sdk(?:\/|$)|pg$)/u.test(
        specifier
      ))
  );
}

// The Sync Command union sits above the capabilities that it combines.
function importsSyncCommandUnion(
  source: Owner,
  target: Owner | undefined
): boolean {
  return (
    source.name === "domain" &&
    target?.name === "domain" &&
    capability(target) === "sync" &&
    capability(source) !== "sync"
  );
}

function importsDomainOutsideSync(
  source: Owner,
  target: Owner | undefined
): boolean {
  return (
    source.name === "protocol" &&
    target?.name === "domain" &&
    source.file !== "src/rpc/v1/sync.ts"
  );
}

function dependsOnDeployment(
  source: Owner,
  target: Owner | undefined
): boolean {
  return (
    source.kind === "packages" &&
    source.name !== "deployment" &&
    target?.kind === "packages" &&
    target.name === "deployment"
  );
}

interface ImportContext {
  readonly source: Owner;
  readonly target: Owner | undefined;
  readonly targetPath: string;
  readonly specifier: string;
  readonly isTestSource: boolean;
}

function domainImportAllowed({
  target,
  specifier,
  isTestSource,
}: ImportContext): boolean {
  return target
    ? target.kind === "packages" &&
        (target.name === "domain" || target.name === "kernel")
    : specifier === "effect" ||
        specifier.startsWith("effect/") ||
        (isTestSource && specifier === "@effect/vitest");
}

// Checked in order; the first that applies reports. A new ownership rule is one more entry.
const ownershipRules: ReadonlyArray<{
  readonly violates: (context: ImportContext) => boolean;
  readonly reason: string;
}> = [
  {
    violates: ({ source, target }) =>
      source.kind === "packages" && target?.kind === "apps",
    reason:
      "Packages depend on shared contracts, not application implementations.",
  },
  {
    violates: ({ source, target }) => dependsOnDeployment(source, target),
    reason:
      "Deployment composes packages, so packages never depend on deployment.",
  },
  {
    violates: ({ isTestSource, targetPath }) =>
      !isTestSource &&
      /(?:^|\/)tests\/|\.test\.[cm]?[jt]sx?$/u.test(targetPath),
    reason: "Production modules cannot import test support.",
  },
  {
    violates: (context) =>
      context.source.name === "domain" && !domainImportAllowed(context),
    reason: "Domain modules depend only on domain, kernel, and Effect.",
  },
  {
    violates: ({ source, target }) => importsSyncCommandUnion(source, target),
    reason: "Capabilities do not import the Sync Command union.",
  },
  {
    violates: ({ source, target }) => importsDomainOutsideSync(source, target),
    reason:
      "Protocol imports domain only for the sync contract. Other contracts declare their own schemas.",
  },
  {
    violates: ({ source, target, specifier }) =>
      importsServerImplementation(source, target, specifier),
    reason:
      "Browser UI depends on browser-safe contracts, not server or host implementations.",
  },
  {
    violates: ({ source, target, specifier }) =>
      crossesPrivateCapability(source, target, specifier),
    reason:
      "Cross-capability imports use the owning capability's public entry point, ports, or adapters.",
  },
  {
    // Tests reach capability internals on purpose.
    violates: ({ source, target, specifier, isTestSource }) =>
      !isTestSource && reachesCapabilityRelatively(source, target, specifier),
    reason:
      "Import another capability through its alias, such as `#client` or `#capabilities/client/adapters`, not a relative path.",
  },
];

/** Checks ownership for literal imports, including relative and package-alias imports. */
export function importOwnershipViolation(
  filename: string,
  specifier: string
): string | undefined {
  const source = owner(filename);

  if (source === undefined) {
    return undefined;
  }

  const targetPath = importedFile(filename, specifier);

  const context: ImportContext = {
    source,
    target: owner(targetPath),
    targetPath,
    specifier,
    isTestSource: /(?:^|\/)tests\/|\.test\.[cm]?[jt]sx?$/u.test(source.file),
  };

  return ownershipRules.find((rule) => rule.violates(context))?.reason;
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
      // oxlint-disable-next-line anti-slop/no-runtime-typeof -- ESTree literals also represent numbers and booleans; import specifiers must be strings.
      if (node.type !== "Literal" || typeof node.value !== "string") {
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
