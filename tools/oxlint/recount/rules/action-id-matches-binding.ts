import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const actionFrameworkFile =
  /\/packages\/app-ui\/src\/action\/(?!action\.ts$)[^/]+$/u;

const idPattern = /^(?<entity>[a-z][a-z-]*)\.(?<verb>[a-z][a-z-]*)$/u;

const capitalize = (word: string) =>
  `${word.charAt(0).toUpperCase()}${word.slice(1)}`;

const pascalCase = (kebab: string) => kebab.split("-").map(capitalize).join("");

function idValue(call: ESTree.CallExpression) {
  const [definition] = call.arguments;

  if (definition?.type !== "ObjectExpression") {
    return null;
  }

  const property = definition.properties.find(
    (candidate) =>
      candidate.type === "Property" &&
      !candidate.computed &&
      candidate.key.type === "Identifier" &&
      candidate.key.name === "id"
  );

  if (property?.type !== "Property") {
    return null;
  }

  return property.value;
}

export const actionIdMatchesBindingRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Give every action a literal id `<entity>.<verb>` bound to `<verb><Entity>Action`.",
    },
    schema: [],
    messages: {
      unbound:
        "Unbound `defineAction` call has no searchable name. Fix: bind it to a const, such as `export const deleteProjectAction = defineAction(...)`.",
      malformedId:
        'Action id must be a literal `<entity>.<verb>`, so tooling and search can match it. Fix: pass a string literal id such as `id: "project.delete"`.',
      actionInFramework:
        "`defineAction` in `src/action/`, which holds the action framework only, so this action has no owner and its area cannot find it. Fix: move it to the area that owns its subject or state, such as `features/project/project-actions.ts` or `components/app-shell/navigation-sidebar-actions.ts`.",
      wrongBinding:
        "Action binding does not match id `{{id}}`, so searching for one name misses the other. Fix: rename the const to `{{expected}}`.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (
          node.callee.type !== "Identifier" ||
          node.callee.name !== "defineAction"
        ) {
          return;
        }

        if (actionFrameworkFile.test(context.filename.replaceAll("\\", "/"))) {
          context.report({ node, messageId: "actionInFramework" });

          return;
        }

        const { parent } = node;

        if (
          parent.type !== "VariableDeclarator" ||
          parent.id.type !== "Identifier" ||
          parent.parent.type !== "VariableDeclaration" ||
          parent.parent.kind !== "const"
        ) {
          context.report({ node, messageId: "unbound" });

          return;
        }

        const value = idValue(node);

        if (value?.type !== "Literal") {
          context.report({ node: value ?? node, messageId: "malformedId" });

          return;
        }

        const id = String(value.value);
        const groups = idPattern.exec(id)?.groups;

        if (groups?.entity === undefined || groups.verb === undefined) {
          context.report({ node: value, messageId: "malformedId" });

          return;
        }

        const verbName = `${groups.verb.charAt(0)}${pascalCase(groups.verb).slice(1)}`;
        const entityName = pascalCase(groups.entity);
        const expected = `${verbName}${entityName}Action`;

        if (parent.id.name !== expected) {
          context.report({
            node: parent.id,
            messageId: "wrongBinding",
            data: { id, expected },
          });
        }
      },
    };
  },
});
