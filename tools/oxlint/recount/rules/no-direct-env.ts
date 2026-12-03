import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree, Scope, SourceCode } from "vite-plus/lint/plugins";

function unwrap(node: ESTree.Node): ESTree.Node {
  if (
    node.type === "ParenthesizedExpression" ||
    node.type === "ChainExpression"
  ) {
    return unwrap(node.expression);
  }

  return node;
}

function hasPropertyName(
  node: ESTree.Node,
  isComputed: boolean,
  name: string
): boolean {
  if (!isComputed && node.type === "Identifier") {
    return node.name === name;
  }

  return node.type === "Literal" && node.value === name;
}

function isProcess(sourceCode: SourceCode, expression: ESTree.Node): boolean {
  const node = unwrap(expression);

  if (node.type === "MemberExpression") {
    return (
      hasPropertyName(node.property, node.computed, "process") &&
      node.object.type === "Identifier" &&
      node.object.name === "globalThis" &&
      sourceCode.isGlobalReference(node.object)
    );
  }

  if (node.type !== "Identifier") {
    return false;
  }

  let scope: Scope | null = sourceCode.getScope(node);

  while (scope !== null) {
    const variable = scope.set.get(node.name);

    if (variable !== undefined) {
      if (variable.defs.length === 0) {
        return node.name === "process";
      }

      return variable.defs.some(
        (definition) =>
          definition.type === "ImportBinding" &&
          definition.parent?.type === "ImportDeclaration" &&
          (definition.parent.source.value === "node:process" ||
            definition.parent.source.value === "process") &&
          (definition.node.type === "ImportDefaultSpecifier" ||
            definition.node.type === "ImportNamespaceSpecifier")
      );
    }

    scope = scope.upper;
  }

  return node.name === "process";
}

function isImportMeta(expression: ESTree.Node): boolean {
  const node = unwrap(expression);

  return (
    node.type === "MetaProperty" &&
    node.meta.name === "import" &&
    node.property.name === "meta"
  );
}

// Vite replaces these with constants at build time, so a check on them is removed from the bundle.
const viteBuildConstants = new Set(["DEV", "PROD", "MODE", "SSR", "BASE_URL"]);

function isViteBuildConstant(env: ESTree.MemberExpression): boolean {
  const { parent } = env;

  return (
    parent.type === "MemberExpression" &&
    parent.object === env &&
    !parent.computed &&
    parent.property.type === "Identifier" &&
    viteBuildConstants.has(parent.property.name)
  );
}

export const noDirectEnvRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Read environment values through Effect Config instead of host environment objects.",
    },
    schema: [],
    messages: {
      config:
        "This code reads `process.env` or `import.meta.env` directly. Ambient env reads bypass typed validation and `ConfigProvider` substitution in tests. Fix: read configuration through Effect `Config`.",
    },
  },
  createOnce(context) {
    function checkDestructuring(
      pattern: ESTree.Node,
      value: ESTree.Node
    ): void {
      if (
        pattern.type !== "ObjectPattern" ||
        !(isProcess(context.sourceCode, value) || isImportMeta(value))
      ) {
        return;
      }

      for (const property of pattern.properties) {
        if (
          property.type === "Property" &&
          hasPropertyName(property.key, property.computed, "env")
        ) {
          context.report({ node: property, messageId: "config" });
        }
      }
    }

    return {
      MemberExpression(node) {
        if (
          hasPropertyName(node.property, node.computed, "env") &&
          (isProcess(context.sourceCode, node.object) ||
            (isImportMeta(node.object) && !isViteBuildConstant(node)))
        ) {
          context.report({ node, messageId: "config" });
        }
      },
      VariableDeclarator(node) {
        if (node.init !== null) {
          checkDestructuring(node.id, node.init);
        }
      },
      AssignmentExpression(node) {
        checkDestructuring(node.left, node.right);
      },
      ImportDeclaration(node) {
        if (
          node.source.value !== "node:process" &&
          node.source.value !== "process"
        ) {
          return;
        }

        for (const specifier of node.specifiers) {
          if (
            specifier.type === "ImportSpecifier" &&
            hasPropertyName(
              specifier.imported,
              specifier.imported.type !== "Identifier",
              "env"
            )
          ) {
            context.report({ node: specifier, messageId: "config" });
          }
        }
      },
    };
  },
});
