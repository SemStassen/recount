import { Predicate } from "effect";
import type { ESTree, SourceCode } from "vite-plus/lint/plugins";

export interface ExpectCall {
  readonly args: ReadonlyArray<ESTree.Node>;
  readonly isNegated: boolean;
  readonly matcher: string;
  readonly subject: ESTree.Node | undefined;
}

const expectModifiers = new Set(["resolves", "rejects", "soft"]);

export function calleeName(callee: ESTree.Node): string | undefined {
  if (callee.type === "Identifier") {
    return callee.name;
  }

  if (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.property.type === "Identifier"
  ) {
    return callee.property.name;
  }

  return undefined;
}

/** Parses `expect(x).not.toBe(y)` into its subject, matcher, polarity and arguments. */
export function readExpect(
  node: ESTree.CallExpression
): ExpectCall | undefined {
  if (
    node.callee.type !== "MemberExpression" ||
    node.callee.computed ||
    node.callee.property.type !== "Identifier"
  ) {
    return undefined;
  }

  const matcher = node.callee.property.name;
  let isNegated = false;
  let current: ESTree.Node = node.callee.object;

  while (
    current.type === "MemberExpression" &&
    !current.computed &&
    current.property.type === "Identifier"
  ) {
    const propertyName = current.property.name;

    if (propertyName === "not") {
      isNegated = true;
    } else if (!expectModifiers.has(propertyName)) {
      return undefined;
    }

    current = current.object;
  }

  if (current.type !== "CallExpression") {
    return undefined;
  }

  const root = current.callee;

  const isExpect =
    (root.type === "Identifier" && root.name === "expect") ||
    (root.type === "MemberExpression" &&
      root.object.type === "Identifier" &&
      root.object.name === "expect");

  if (!isExpect) {
    return undefined;
  }

  return {
    args: node.arguments,
    isNegated,
    matcher,
    subject: current.arguments[0],
  };
}

function isAstNode(value: unknown): value is ESTree.Node {
  return (
    typeof value === "object" &&
    value != null &&
    "type" in value &&
    typeof value.type === "string"
  );
}

export function walkAst(
  sourceCode: SourceCode,
  node: ESTree.Node | null | undefined,
  visit: (child: ESTree.Node) => void
): void {
  if (node == null) {
    return;
  }

  visit(node);

  for (const key of sourceCode.visitorKeys[node.type] ?? []) {
    if (!Predicate.hasProperty(node, key)) {
      continue;
    }

    const value = node[key];

    if (Array.isArray(value)) {
      for (const item of value) {
        if (isAstNode(item)) {
          walkAst(sourceCode, item, visit);
        }
      }
    } else if (isAstNode(value)) {
      walkAst(sourceCode, value, visit);
    }
  }
}
