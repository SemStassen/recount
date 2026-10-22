import type { ESTree } from "vite-plus/lint/plugins";

/** Matches `Effect.<name>(...)` through the repository's conventional `Effect` namespace import. */
export function isEffectCall(
  node: ESTree.CallExpression,
  name: string
): boolean {
  const { callee } = node;

  return (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.object.type === "Identifier" &&
    callee.object.name === "Effect" &&
    callee.property.type === "Identifier" &&
    callee.property.name === name
  );
}
