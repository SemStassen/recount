import { defineRolldownBabelPreset } from "@rolldown/plugin-babel";

interface BabelNode {
  readonly type: string;
  readonly name?: string;
  readonly generator?: boolean;
}

interface BabelIdentifier extends BabelNode {
  readonly type: "Identifier";
  readonly name: string;
}

interface BabelBlockStatement extends BabelNode {
  readonly type: "BlockStatement";
  readonly body: Array<BabelNode>;
}

interface BabelFunctionExpression extends BabelNode {
  readonly type: "FunctionExpression";
  readonly generator?: boolean;
  readonly body?: BabelBlockStatement;
}

interface BabelBinding {
  readonly constant: boolean;
  readonly scope: BabelScope;
}

interface BabelScope {
  readonly parent: BabelScope | null | undefined;
  readonly path: { readonly isProgram: () => boolean };
  readonly getBinding: (name: string) => BabelBinding | undefined;
  readonly generateUidIdentifier: (name: string) => BabelIdentifier;
}

interface BabelVisitors {
  readonly FunctionExpression?: (
    path: BabelPath<BabelFunctionExpression>
  ) => void;
  readonly ThisExpression?: (path: BabelPath) => void;
  readonly Super?: (path: BabelPath) => void;
  readonly MetaProperty?: (path: BabelPath) => void;
  readonly ReferencedIdentifier?: (path: BabelPath) => void;
}

interface BabelPath<N extends BabelNode = BabelNode> {
  readonly node: N;
  readonly scope: BabelScope;
  readonly getFunctionParent: () => BabelPath | null;
  readonly isProgram: () => boolean;
  readonly traverse: (visitors: BabelVisitors) => void;
  readonly pushContainer: (key: "body", node: BabelNode) => void;
  readonly replaceWith: (node: BabelNode) => void;
  readonly skip: () => void;
  readonly findParent: (
    predicate: (path: BabelPath) => boolean
  ) => BabelPath | null;
}

interface BabelTypes {
  readonly arrowFunctionExpression: (
    params: ReadonlyArray<BabelNode>,
    body: BabelNode
  ) => BabelNode;
  readonly blockStatement: (
    body: ReadonlyArray<BabelNode>
  ) => BabelBlockStatement;
  readonly callExpression: (
    callee: BabelNode,
    args: ReadonlyArray<BabelNode>
  ) => BabelNode;
  readonly cloneNode: <N extends BabelNode>(node: N) => N;
  readonly functionDeclaration: (
    id: BabelIdentifier,
    params: ReadonlyArray<BabelNode>,
    body: BabelBlockStatement
  ) => BabelNode;
  readonly identifier: (name: string) => BabelIdentifier;
  readonly objectExpression: (
    properties: ReadonlyArray<BabelNode>
  ) => BabelNode;
  readonly objectPattern: (properties: ReadonlyArray<BabelNode>) => BabelNode;
  readonly objectProperty: (
    key: BabelNode,
    value: BabelNode,
    isComputed?: boolean,
    isShorthand?: boolean
  ) => BabelNode;
  readonly returnStatement: (argument: BabelNode) => BabelNode;
  readonly variableDeclaration: (
    kind: "const",
    declarations: ReadonlyArray<BabelNode>
  ) => BabelNode;
  readonly variableDeclarator: (id: BabelNode, init: BabelNode) => BabelNode;
}

interface BabelPluginApi {
  readonly types: BabelTypes;
}

const isWithinScope = (scope: BabelScope, ancestor: BabelScope): boolean => {
  let current: BabelScope | null | undefined = scope;

  while (current != null) {
    if (current === ancestor) {
      return true;
    }

    current = current.parent;
  }

  return false;
};

/**
 * React Compiler 1.0 bails out of compiling any component or hook that contains
 * a `YieldExpression`. Hoisting nested `function*` expressions to module scope
 * before React Compiler runs keeps inline Effect generators compatible with
 * automatic memoization while preserving captured reactive dependencies via a
 * lazy thunk (avoiding TDZ when referencing the enclosing `const form = ...`).
 */
export function hoistNestedGeneratorsPlugin({ types: t }: BabelPluginApi) {
  return {
    name: "recount-hoist-nested-generators",
    visitor: {
      Program: {
        enter(programPath: BabelPath) {
          programPath.traverse({
            FunctionExpression(path) {
              if (path.node.generator !== true) {
                return;
              }

              if (path.getFunctionParent() === null) {
                return;
              }

              const capturedNames: Array<string> = [];
              const seenNames = new Set<string>();
              const state = { canHoist: true };

              path.traverse({
                ThisExpression() {
                  state.canHoist = false;
                },
                Super() {
                  state.canHoist = false;
                },
                MetaProperty() {
                  state.canHoist = false;
                },
                ReferencedIdentifier(idPath) {
                  if (!state.canHoist) {
                    return;
                  }

                  const { name } = idPath.node;

                  if (name === undefined || seenNames.has(name)) {
                    return;
                  }

                  if (name === "arguments") {
                    state.canHoist = false;

                    return;
                  }

                  const binding = idPath.scope.getBinding(name);

                  if (
                    binding === undefined ||
                    isWithinScope(binding.scope, path.scope) ||
                    binding.scope.path.isProgram()
                  ) {
                    return;
                  }

                  if (!binding.constant) {
                    state.canHoist = false;

                    return;
                  }

                  // A parameter default runs before the generator body's destructuring.
                  const isInGeneratorParam =
                    idPath.findParent(
                      (parent) =>
                        parent.node === path.node.body ||
                        parent.node === path.node
                    )?.node === path.node;

                  if (isInGeneratorParam) {
                    state.canHoist = false;

                    return;
                  }

                  seenNames.add(name);
                  capturedNames.push(name);
                },
              });

              if (!state.canHoist) {
                return;
              }

              const genId =
                programPath.scope.generateUidIdentifier("hoistedGen");

              const clonedGenerator = t.cloneNode(path.node);

              if (capturedNames.length === 0) {
                programPath.pushContainer(
                  "body",
                  t.variableDeclaration("const", [
                    t.variableDeclarator(genId, clonedGenerator),
                  ])
                );
                path.replaceWith(genId);
                path.skip();

                return;
              }

              const ctxId = programPath.scope.generateUidIdentifier("ctx");
              const { body } = clonedGenerator;

              if (body === undefined) {
                return;
              }

              const destructure = t.variableDeclaration("const", [
                t.variableDeclarator(
                  t.objectPattern(
                    capturedNames.map((name) =>
                      t.objectProperty(
                        t.identifier(name),
                        t.identifier(name),
                        false,
                        true
                      )
                    )
                  ),
                  t.callExpression(t.cloneNode(ctxId), [])
                ),
              ]);

              body.body.unshift(destructure);

              const factory = t.functionDeclaration(
                genId,
                [ctxId],
                t.blockStatement([t.returnStatement(clonedGenerator)])
              );

              programPath.pushContainer("body", factory);

              const thunk = t.arrowFunctionExpression(
                [],
                t.objectExpression(
                  capturedNames.map((name) =>
                    t.objectProperty(
                      t.identifier(name),
                      t.identifier(name),
                      false,
                      true
                    )
                  )
                )
              );

              path.replaceWith(t.callExpression(genId, [thunk]));
              path.skip();
            },
          });
        },
      },
    },
  };
}

export const hoistNestedGeneratorsPreset = () =>
  defineRolldownBabelPreset({
    preset: () => ({ plugins: [hoistNestedGeneratorsPlugin] }),
    rolldown: {
      filter: { code: /\bfunction\s*\*/u },
      applyToEnvironmentHook: (env) => env.config.consumer === "client",
    },
  });
