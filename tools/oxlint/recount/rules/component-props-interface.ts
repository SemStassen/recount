import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const isComponentName = (name: string) => /^[A-Z]/u.test(name);

const propsAnnotation = (parameter: ESTree.Node | undefined) =>
  parameter?.type === "Identifier" || parameter?.type === "ObjectPattern"
    ? parameter.typeAnnotation
    : undefined;

export const componentPropsInterfaceRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Declare a component's props as a named `<Component>Props` interface.",
    },
    schema: [],
    messages: {
      inlineProps:
        "Declare these props as `interface {{name}}Props { ... }` above the component.",
      otherPropsName:
        "Type the props of `{{name}}` as `{{name}}Props`, an interface above the component.",
      propsTypeAlias:
        "Declare `{{name}}` as an interface, not as a type alias of an object type.",
    },
  },
  createOnce(context) {
    const importedNames = new Set<string>();

    const checkProps = (
      name: string,
      parameters: ReadonlyArray<ESTree.Node>
    ) => {
      // A component takes only its props. A PascalCase function with more parameters builds a schema or a type.
      if (parameters.length > 1) {
        return;
      }

      const annotation = propsAnnotation(parameters[0]);

      if (annotation === undefined || annotation === null) {
        return;
      }

      const propsType = annotation.typeAnnotation;

      if (propsType.type === "TSTypeLiteral") {
        context.report({
          node: annotation,
          messageId: "inlineProps",
          data: { name },
        });

        return;
      }

      // A component can take a props type from another package, or a generic derivation such as `BaseProps<ComponentProps<"div">>`, as it is.
      const isBorrowedProps =
        propsType.type === "TSTypeReference" &&
        ((propsType.typeArguments !== undefined &&
          propsType.typeArguments !== null) ||
          (propsType.typeName.type === "Identifier" &&
            importedNames.has(propsType.typeName.name)));

      const isOwnProps =
        propsType.type === "TSTypeReference" &&
        propsType.typeName.type === "Identifier" &&
        propsType.typeName.name === `${name}Props`;

      if (!isOwnProps && !isBorrowedProps) {
        context.report({
          node: annotation,
          messageId: "otherPropsName",
          data: { name },
        });
      }
    };

    return {
      Program() {
        importedNames.clear();
      },
      ImportDeclaration(node) {
        // A props type from this package belongs to another component, which must not share it.
        if (/^[.#]/u.test(node.source.value)) {
          return;
        }

        for (const specifier of node.specifiers) {
          importedNames.add(specifier.local.name);
        }
      },
      FunctionDeclaration(node) {
        if (node.id !== null && isComponentName(node.id.name)) {
          checkProps(node.id.name, node.params);
        }
      },
      VariableDeclarator(node) {
        if (
          node.id.type === "Identifier" &&
          isComponentName(node.id.name) &&
          (node.init?.type === "ArrowFunctionExpression" ||
            node.init?.type === "FunctionExpression")
        ) {
          checkProps(node.id.name, node.init.params);
        }
      },
      TSTypeAliasDeclaration(node) {
        if (
          node.id.name.endsWith("Props") &&
          node.typeAnnotation.type === "TSTypeLiteral"
        ) {
          context.report({
            node: node.id,
            messageId: "propsTypeAlias",
            data: { name: node.id.name },
          });
        }
      },
    };
  },
});
