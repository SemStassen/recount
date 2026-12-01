import { Predicate } from "effect";
import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { capability, owner } from "./import-ownership.ts";
import type { Owner } from "./import-ownership.ts";

const commandTagPattern =
  /^(?<capability>[a-z][a-z-]*)\/(?<name>[A-Z][A-Za-z]*)$/u;

const operationTagPattern =
  /^[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$/u;

const commandBuilders = new Set(["WorkspaceCommand"]);
const isCommandName = (name: string) => /^[A-Z]\w*Command$/u.test(name);

function isCommandBuilderCall(
  callee: ESTree.Expression,
  localCommandBuilders: ReadonlySet<string>
): boolean {
  if (callee.type === "Identifier") {
    return (
      commandBuilders.has(callee.name) || localCommandBuilders.has(callee.name)
    );
  }

  return (
    callee.type === "MemberExpression" &&
    callee.property.type === "Identifier" &&
    commandBuilders.has(callee.property.name)
  );
}

export const commandConventionsRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Enforce Command and RPC tag/handler conventions: Command tags match their capability and binding, plain RPC/IPC tags use kebab-case, and RPC handlers never construct Commands.",
    },
    schema: [],
    messages: {
      malformedTag:
        "This `WorkspaceCommand` tag is not a valid literal `<capability>/<VerbEntity>`. Command tags are part of the wire contract. Fix: pass a literal tag such as `client/CreateClient`.",
      wrongCapability:
        "The tag `{{tag}}` names capability `{{tagCapability}}`, but the Command lives in `{{fileCapability}}`. A Command tag is wire contract and must match its owning capability. Fix: rename the tag to `{{fileCapability}}/...` or move the Command.",
      wrongBinding:
        "This Command tagged `{{tag}}` is bound to another name instead of `{{expected}}`. Mismatched binding names break searches between wire tags and code. Fix: bind it as `export const {{expected}} = WorkspaceCommand(...)`.",
      operationTag:
        "This RPC tag or IPC channel does not use `<capability>/<operation>` kebab-case. Inconsistent operation names drift across contracts and traces. Fix: write a kebab-case tag such as `time-entry/list-range`.",
      handlerMakesCommand:
        "This RPC handler constructs a Command with `.make` or `.makeEffect`. Clients make Commands so generated ids and defaults run once where the write originates. Fix: accept the decoded Command envelope on the RPC and pass it straight to the dispatcher.",
    },
  },
  createOnce(context) {
    const localCommandBuilders = new Set<string>();
    let source: Owner | undefined;
    let isRpcHandlerFile = false;

    return {
      before() {
        localCommandBuilders.clear();
        source = owner(context.filename);
        isRpcHandlerFile =
          source?.name === "runtime-server" &&
          source.file.startsWith("src/rpc/");

        return true;
      },
      ImportSpecifier(node) {
        if (
          node.imported.type === "Identifier" &&
          commandBuilders.has(node.imported.name)
        ) {
          localCommandBuilders.add(node.local.name);
        }
      },
      VariableDeclarator(node) {
        const { id, init } = node;

        if (
          id.type !== "Identifier" ||
          init?.type !== "CallExpression" ||
          !isCommandBuilderCall(init.callee, localCommandBuilders)
        ) {
          return;
        }

        const [tagArgument] = init.arguments;

        if (tagArgument?.type !== "Literal") {
          context.report({ node: init, messageId: "malformedTag" });

          return;
        }

        const tag = String(tagArgument.value);
        const groups = commandTagPattern.exec(tag)?.groups;

        if (groups?.capability === undefined || groups.name === undefined) {
          context.report({ node: tagArgument, messageId: "malformedTag" });

          return;
        }

        const fileCapability = capability(source);

        if (
          fileCapability !== undefined &&
          fileCapability !== groups.capability
        ) {
          context.report({
            node: tagArgument,
            messageId: "wrongCapability",
            data: { tag, tagCapability: groups.capability, fileCapability },
          });
        }

        const expected = `${groups.name}Command`;

        if (id.name !== expected) {
          context.report({
            node: id,
            messageId: "wrongBinding",
            data: { tag, expected },
          });
        }
      },
      CallExpression(node) {
        const { callee } = node;

        if (
          isRpcHandlerFile &&
          callee.type === "MemberExpression" &&
          callee.object.type === "Identifier" &&
          callee.property.type === "Identifier" &&
          isCommandName(callee.object.name) &&
          (callee.property.name === "make" ||
            callee.property.name === "makeEffect")
        ) {
          context.report({ node, messageId: "handlerMakesCommand" });

          return;
        }

        const isRpcMake =
          callee.type === "MemberExpression" &&
          callee.object.type === "Identifier" &&
          callee.object.name === "Rpc" &&
          callee.property.type === "Identifier" &&
          callee.property.name === "make";

        const isIpcContract =
          callee.type === "Identifier" && callee.name === "defineIpcContract";

        if (!isRpcMake && !isIpcContract) {
          return;
        }

        const [tag] = node.arguments;

        if (
          tag?.type === "Literal" &&
          Predicate.isString(tag.value) &&
          !operationTagPattern.test(tag.value)
        ) {
          context.report({ node: tag, messageId: "operationTag" });
        }
      },
    };
  },
});
