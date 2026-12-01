import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

import { isEffectCall, memberPropertyName, withoutPipe } from "../ast-utils.ts";
import { capability, owner } from "./import-ownership.ts";
import type { Owner } from "./import-ownership.ts";

// `Context.Service<...>()`, the call that takes the key.
const isServiceFactory = (node: ESTree.Node): boolean =>
  node.type === "CallExpression" &&
  node.callee.type === "MemberExpression" &&
  node.callee.property.type === "Identifier" &&
  node.callee.property.name === "Service";

const isContextService = (node: ESTree.Node | null): boolean =>
  node?.type === "CallExpression" &&
  node.callee.type === "CallExpression" &&
  memberPropertyName(node.callee.callee, "Context") === "Service";

// `Effect.gen(…)`, optionally followed by `.pipe(…)`.
const effectGen = (
  node: ESTree.Node | undefined
): ESTree.CallExpression | undefined => {
  const call = withoutPipe(node);

  if (call?.type === "CallExpression" && isEffectCall(call, "gen")) {
    return call;
  }

  return undefined;
};

// `Layer.effect(Service, …)`, optionally followed by `.pipe(…)`.
const layerService = (node: ESTree.Node | null): string | undefined => {
  const call = withoutPipe(node);

  if (
    call?.type !== "CallExpression" ||
    memberPropertyName(call.callee, "Layer") === null
  ) {
    return undefined;
  }

  const [service] = call.arguments;

  return service?.type === "Identifier" ? service.name : undefined;
};

// The service of `yield* Mailer` or `yield* FileSystem.FileSystem`. A lowercase member, such as
// `Effect.scope` or `DateTime.now`, yields a value, not a service.
const serviceIdentifier = (argument: ESTree.Node | null | undefined) => {
  if (argument?.type === "Identifier") {
    return argument;
  }

  if (
    argument?.type === "MemberExpression" &&
    argument.object.type === "Identifier" &&
    /^[A-Z]/u.test(argument.object.name) &&
    argument.property.type === "Identifier"
  ) {
    return argument.property;
  }

  return null;
};

export const serviceConventionsRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Enforce Context.Service conventions: package/capability keys, named Shape interfaces, static readonly layer, Service.of returns, and camelCase yielded bindings.",
    },
    schema: [],
    messages: {
      serviceKey:
        'This `Context.Service` key does not match its package and capability path. Mismatched keys risk colliding or drifting from module ownership. Fix: set the service key to `"{{expected}}"`.',
      inlineShape:
        "This `Context.Service` passes an inline object type literal for its shape. Inline shapes bloat class headers and cannot be referenced by name. Fix: declare `interface <Service>Shape { ... }` above the class and pass `Context.Service<Service, ServiceShape>()`.",
      serviceOf:
        "This `Layer.effect` generator returns a raw value instead of `{{service}}.of({...})`. Returning without `.of` loses contextual parameter typing from the service shape. Fix: return `{{service}}.of({ ... })` with inline members.",
      staticLayer:
        "This module exports a separate layer constant for `{{service}}` declared in the same file. Separate bindings split the service from its default layer. Fix: move it onto `{{service}}` as `static readonly layer`, so callers write `{{service}}.layer`.",
      bindingName:
        "This binding names yielded service `{{service}}` differently from its tag. Inconsistent local names make cross-file service searches harder. Fix: bind it as `const {{expected}} = yield* {{service}};`.",
    },
  },
  createOnce(context) {
    let source: Owner | undefined;

    return {
      before() {
        source = owner(context.filename);

        return true;
      },
      Program(program) {
        const statements = program.body.map((statement) =>
          statement.type === "ExportNamedDeclaration" ||
          statement.type === "ExportDefaultDeclaration"
            ? statement.declaration
            : statement
        );

        const services = new Set(
          statements.flatMap((statement) =>
            statement?.type === "ClassDeclaration" &&
            statement.id !== null &&
            isContextService(statement.superClass)
              ? [statement.id.name]
              : []
          )
        );

        if (services.size === 0) {
          return;
        }

        for (const statement of statements) {
          if (statement?.type !== "VariableDeclaration") {
            continue;
          }

          for (const declarator of statement.declarations) {
            const service = layerService(declarator.init);

            if (service !== undefined && services.has(service)) {
              context.report({
                node: declarator,
                messageId: "staticLayer",
                data: { service },
              });
            }
          }
        }
      },
      ClassDeclaration(node) {
        const { id, superClass } = node;

        if (
          id === null ||
          source === undefined ||
          superClass?.type !== "CallExpression" ||
          !isServiceFactory(superClass.callee)
        ) {
          return;
        }

        const [key] = superClass.arguments;

        // Two capabilities may use the same class name.
        const expected = `@recount/${[source.name, capability(source), id.name].filter(Boolean).join("/")}`;

        if (key?.type !== "Literal" || key.value !== expected) {
          context.report({
            node: key ?? superClass,
            messageId: "serviceKey",
            data: { expected },
          });
        }
      },
      CallExpression(node) {
        if (
          memberPropertyName(node.callee, "Context") === "Service" &&
          node.typeArguments?.params[1]?.type === "TSTypeLiteral"
        ) {
          context.report({
            node: node.typeArguments.params[1],
            messageId: "inlineShape",
          });

          return;
        }

        const [service, effect] = node.arguments;

        if (
          memberPropertyName(node.callee, "Layer") !== "effect" ||
          service?.type !== "Identifier"
        ) {
          return;
        }

        const generator = effectGen(effect)?.arguments.at(-1);

        if (
          generator?.type !== "FunctionExpression" ||
          !generator.generator ||
          generator.body === null
        ) {
          return;
        }

        // The service is the final return of the generator, at its top level.
        for (const statement of generator.body.body) {
          if (statement.type !== "ReturnStatement") {
            continue;
          }

          const value = statement.argument;

          if (
            value?.type === "CallExpression" &&
            memberPropertyName(value.callee, service.name) === "of"
          ) {
            continue;
          }

          context.report({
            node: statement,
            messageId: "serviceOf",
            data: { service: service.name },
          });
        }
      },
      VariableDeclarator(node) {
        const { id, init } = node;

        if (
          id.type !== "Identifier" ||
          init?.type !== "YieldExpression" ||
          !init.delegate
        ) {
          return;
        }

        const service = serviceIdentifier(init.argument)?.name ?? "";

        // `Alchemy.ALCHEMY_DEV` is a constant, not a service.
        if (!/^[A-Z][a-z]/u.test(service)) {
          return;
        }

        const expected = `${service.charAt(0).toLowerCase()}${service.slice(1)}`;

        if (id.name !== expected) {
          context.report({
            node: id,
            messageId: "bindingName",
            data: { service, expected },
          });
        }
      },
    };
  },
});
