import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("component-props-interface", () => {
  test("rejects component props that are not the component's own interface", () => {
    const reports = reportsPerCase(
      "component-props-interface",
      {
        allowed: [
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
        rejected: [
          `export function Button({ label }: { label: string }) { return <button>{label}</button>; }`,
          `export function Button(props: { label: string }) { return <button>{props.label}</button>; }`,
          `export const Button = ({ label }: { label: string }) => <button>{label}</button>;`,
          `interface LabelProps { label: string }
export function Button({ label }: LabelProps) { return <button>{label}</button>; }`,
          `type ButtonProps = { label: string };`,
          `import type { ButtonProps } from "./button.tsx";
export function IconButton({ label }: ButtonProps) { return <button>{label}</button>; }`,
          `import type { ButtonProps } from "#components/button.tsx";
export function IconButton({ label }: ButtonProps) { return <button>{label}</button>; }`,
        ],
      },
      "case.tsx"
    );

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1, 1, 1, 1]);
  });
});
