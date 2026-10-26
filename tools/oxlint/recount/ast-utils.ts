import type { ESTree } from "vite-plus/lint/plugins";

/** The property name of `<object>.<name>`, or null for any other node. */
export function memberPropertyName(
  node: ESTree.Node,
  object: string
): string | null {
  return node.type === "MemberExpression" &&
    !node.computed &&
    node.object.type === "Identifier" &&
    node.object.name === object &&
    node.property.type === "Identifier"
    ? node.property.name
    : null;
}

/**
 * Matches `Effect.<name>(...)` through the conventional `Effect` namespace import of the
 * repository.
 */
export function isEffectCall(
  node: ESTree.CallExpression,
  name: string
): boolean {
  return memberPropertyName(node.callee, "Effect") === name;
}

/** The call that a trailing `.pipe(...)` applies to, or the node itself if there is no pipe. */
export function withoutPipe(node: ESTree.Node | null | undefined) {
  return node?.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    !node.callee.computed &&
    node.callee.property.type === "Identifier" &&
    node.callee.property.name === "pipe"
    ? node.callee.object
    : node;
}
