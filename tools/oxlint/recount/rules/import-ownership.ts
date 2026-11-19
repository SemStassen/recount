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

  if (source.kind === "packages" && target?.kind === "apps") {
    return "Packages depend on shared contracts, not application implementations.";
  }

  if (
    source.kind === "packages" &&
    source.name !== "deployment" &&
    target?.kind === "packages" &&
    target.name === "deployment"
  ) {
    return "Deployment composes packages, so packages never depend on deployment.";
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

  const seedOrFixture = /(?:^|\/)(?:seed|fixtures)\//u;

  if (
    target !== undefined &&
    seedOrFixture.test(targetPath) &&
    !isTestSource &&
    !seedOrFixture.test(source.file) &&
    !(source.name === "deployment" && source.file === "src/preview-seed.ts")
  ) {
    return "Only tests, seeds, fixtures, and the preview seed import seeds and fixtures.";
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
    source.file !== "src/rpc/v1/sync.ts"
  ) {
    return "Protocol imports domain only for the sync contract. Other contracts declare their own schemas.";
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
