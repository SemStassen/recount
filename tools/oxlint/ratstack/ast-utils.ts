import { Predicate } from "effect";
import type {
  Definition,
  ESTree,
  Scope,
  Variable,
} from "vite-plus/lint/plugins";

export interface ImportIdentity {
  readonly module: string;
  readonly name: string | null;
}

export function unwrapExpression(node: ESTree.Expression): ESTree.Expression {
  let current = node;

  while (
    current.type === "ParenthesizedExpression" ||
    current.type === "ChainExpression" ||
    current.type === "TSAsExpression" ||
    current.type === "TSNonNullExpression" ||
    current.type === "TSSatisfiesExpression" ||
    current.type === "TSInstantiationExpression" ||
    current.type === "TSTypeAssertion"
  ) {
    current = current.expression;
  }

  return current;
}

/** The property name of `<object>.<name>`, or null for any other node. */
export function memberPropertyName(
  node: ESTree.Node,
  object: string
): string | null {
  if (
    node.type === "MemberExpression" &&
    !node.computed &&
    node.object.type === "Identifier" &&
    node.object.name === object &&
    node.property.type === "Identifier"
  ) {
    return node.property.name;
  }

  return null;
}

export function staticMemberPropertyName(
  node: ESTree.MemberExpression
): string | null {
  if (!node.computed && node.property.type === "Identifier") {
    return node.property.name;
  }

  if (
    node.computed &&
    node.property.type === "Literal" &&
    Predicate.isString(node.property.value)
  ) {
    return node.property.value;
  }

  return null;
}

export function findVariable(
  name: string,
  scope: Scope | null
): Variable | undefined {
  let current = scope;

  while (current !== null) {
    const variable = current.set.get(name);

    if (variable !== undefined) {
      return variable;
    }

    current = current.upper;
  }

  return undefined;
}

function isImmutableVariable(variable: Variable): boolean {
  return variable.references.every(
    (reference) => !reference.isWrite() || reference.init
  );
}

function importedSpecifierName(specifier: ESTree.ImportSpecifier): string {
  return specifier.imported.type === "Identifier"
    ? specifier.imported.name
    : specifier.imported.value;
}

function importDefinitionIdentity(
  definition: Definition
): ImportIdentity | null {
  const { parent } = definition.node;

  if (
    definition.type !== "ImportBinding" ||
    parent?.type !== "ImportDeclaration"
  ) {
    return null;
  }

  return {
    module: parent.source.value,
    name:
      definition.node.type === "ImportSpecifier"
        ? importedSpecifierName(definition.node)
        : null,
  };
}

export function resolveImportIdentity(
  expression: ESTree.Expression,
  scope: Scope | null,
  getScope: (node: ESTree.Node) => Scope,
  seen = new Set<Definition["node"]>()
): ImportIdentity | null {
  const target = unwrapExpression(expression);

  if (target.type !== "Identifier") {
    return null;
  }

  const variable = findVariable(target.name, scope);
  const [definition] = variable?.defs ?? [];

  if (
    variable === undefined ||
    definition === undefined ||
    seen.has(definition.node)
  ) {
    return null;
  }

  const direct = importDefinitionIdentity(definition);

  if (direct !== null) {
    return direct;
  }

  if (
    definition.type === "Variable" &&
    definition.node.type === "VariableDeclarator" &&
    definition.node.init !== null &&
    isImmutableVariable(variable)
  ) {
    seen.add(definition.node);

    return resolveImportIdentity(
      definition.node.init,
      getScope(definition.node),
      getScope,
      seen
    );
  }

  return null;
}

export function isEffectModuleCall(
  node: ESTree.CallExpression,
  name: string,
  scope: Scope | null,
  getScope: (target: ESTree.Node) => Scope
): boolean {
  const callee = unwrapExpression(node.callee);

  if (
    memberPropertyName(callee, "Effect") === name &&
    callee.type === "MemberExpression" &&
    callee.object.type === "Identifier" &&
    findVariable(callee.object.name, scope) === undefined
  ) {
    return true;
  }

  const direct = resolveImportIdentity(callee, scope, getScope);

  if (direct?.module === "effect/Effect" && direct.name === name) {
    return true;
  }

  if (callee.type !== "MemberExpression") {
    return false;
  }

  const property = staticMemberPropertyName(callee);

  if (property !== name) {
    return false;
  }

  const owner = resolveImportIdentity(callee.object, scope, getScope);

  return (
    (owner?.module === "effect" && owner.name === "Effect") ||
    (owner?.module === "effect/Effect" && owner.name === null)
  );
}

export function isEffectCall(
  node: ESTree.CallExpression,
  name: string
): boolean {
  return memberPropertyName(node.callee, "Effect") === name;
}

/** The call that a trailing `.pipe(...)` applies to, or the node itself if there is no pipe. */
export function withoutPipe(node: ESTree.Node | null | undefined) {
  if (
    node?.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    !node.callee.computed &&
    node.callee.property.type === "Identifier" &&
    node.callee.property.name === "pipe"
  ) {
    return node.callee.object;
  }

  return node;
}

export function isModuleScopedNode(node: ESTree.Node): boolean {
  let current: ESTree.Node | null = node.parent;

  while (current !== null && current.type !== "Program") {
    if (
      current.type === "ArrowFunctionExpression" ||
      current.type === "FunctionDeclaration" ||
      current.type === "FunctionExpression" ||
      current.type === "StaticBlock" ||
      current.type === "TSDeclareFunction" ||
      current.type === "TSModuleBlock"
    ) {
      return false;
    }

    current = current.parent;
  }

  return current?.type === "Program";
}
