import { describe } from "@effect/vitest";

import { componentPropsInterfaceRule } from "../rules/component-props-interface.ts";
import { ruleTester } from "./rule-tester.ts";

describe("component-props-interface", () => {
  describe("rejects component props that are not the component's own interface", () => {
    ruleTester.run("component-props-interface", componentPropsInterfaceRule, {
      valid: [
        `interface ButtonProps { label: string }
export function Button({ label }: ButtonProps) { return <button>{label}</button>; }`,
        `interface ButtonProps { label: string }
export const Button = ({ label }: ButtonProps) => <button>{label}</button>;`,
        `import type { ErrorComponentProps } from "router";
export function RouteError({ error }: ErrorComponentProps) { return <p>{String(error)}</p>; }`,
        `export function Row(props: React.ComponentProps<"tr">) { return <tr {...props} />; }`,
        `function formatLabel({ label }: { label: string }) { return label; }`,
        `export const TaggedCommand = <Tag extends string>(tag: Tag, fields: Fields) => Schema.TaggedStruct(tag, fields);`,
      ],
      invalid: [
        {
          code: `export function Button({ label }: { label: string }) { return <button>{label}</button>; }`,
          errors: 1,
        },
        {
          code: `export function Button(props: { label: string }) { return <button>{props.label}</button>; }`,
          errors: 1,
        },
        {
          code: `export const Button = ({ label }: { label: string }) => <button>{label}</button>;`,
          errors: 1,
        },
        {
          code: `interface LabelProps { label: string }
export function Button({ label }: LabelProps) { return <button>{label}</button>; }`,
          errors: 1,
        },
        { code: `type ButtonProps = { label: string };`, errors: 1 },
        {
          code: `import type { ButtonProps } from "./button.tsx";
export function IconButton({ label }: ButtonProps) { return <button>{label}</button>; }`,
          errors: 1,
        },
        {
          code: `import type { ButtonProps } from "#components/button.tsx";
export function IconButton({ label }: ButtonProps) { return <button>{label}</button>; }`,
          errors: 1,
        },
      ],
    });
  });
});
