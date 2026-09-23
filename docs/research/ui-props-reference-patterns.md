# UI props reference patterns

Research date: 2026-09-23. These findings inspect the locally cached repositories configured as references, not necessarily their latest upstream revisions. Links pin the inspected commits. Samples establish concrete patterns, not repository-wide rules.

## Findings

### Hazel

Cache: `HazelChat/hazel` at `f033d6058021f0cac6a4e461c902122eab32ed91`.

- Button extends React Aria's `ButtonProps` and Tailwind `VariantProps`; it does not redeclare children. Input similarly extends React Aria input props. These wrappers preserve their upstream children contract. [Button, lines 86–103](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/components/ui/button.tsx#L86-L103), [Input, lines 9–32](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/components/ui/input.tsx#L9-L32).
- TableHeader and TableRow inherit React Aria's generic props. Table explicitly replaces only `className` with a string contract; children remain inherited. [Table props, lines 32–39](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/components/ui/table.tsx#L32-L39), [Header, lines 155–157](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/components/ui/table.tsx#L155-L157), [Row, lines 200–202](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/components/ui/table.tsx#L200-L202).
- Styling composition is a runtime `cx` helper that accepts a string or state callback and merges Tailwind classes using `composeRenderProps`. It is not coupled to a children type helper. [cx, lines 12–27](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/lib/primitive.ts#L12-L27).

### Maple

Cache: `MapleTechLabs/maple` at `d692e564913cc391cf8e6cdd105df2e2a23f4200`.

- Button extends Base UI `useRender.ComponentProps<"button">`, adding only variants and loading. It inherits children and className, merges styles, and uses `useRender`. [Button, lines 50–90](https://github.com/MapleTechLabs/maple/blob/d692e564913cc391cf8e6cdd105df2e2a23f4200/packages/ui/src/components/ui/button.tsx#L50-L90).
- Table parts use `React.ComponentProps` for their native elements, with no required-children override. [Table, lines 6–31](https://github.com/MapleTechLabs/maple/blob/d692e564913cc391cf8e6cdd105df2e2a23f4200/packages/ui/src/components/ui/table.tsx#L6-L31), [Row and cells, lines 57–93](https://github.com/MapleTechLabs/maple/blob/d692e564913cc391cf8e6cdd105df2e2a23f4200/packages/ui/src/components/ui/table.tsx#L57-L93).
- Input omits and replaces `size`, preserving the rest of Base UI's props. Its explicit `controlClassName` separates styling the inner control from styling the wrapper. [Input, lines 7–17](https://github.com/MapleTechLabs/maple/blob/d692e564913cc391cf8e6cdd105df2e2a23f4200/packages/ui/src/components/ui/input.tsx#L7-L17).
- Required children are local choices: PageLayout.Root requires ReactNode, Header makes children optional, and RightSidebarTrigger requires an element because it clones a click handler onto it. [Root, line 64](https://github.com/MapleTechLabs/maple/blob/d692e564913cc391cf8e6cdd105df2e2a23f4200/packages/ui/src/components/ui/page-layout.tsx#L64), [Header, lines 147–153](https://github.com/MapleTechLabs/maple/blob/d692e564913cc391cf8e6cdd105df2e2a23f4200/packages/ui/src/components/ui/page-layout.tsx#L147-L153), [Trigger, lines 405–410](https://github.com/MapleTechLabs/maple/blob/d692e564913cc391cf8e6cdd105df2e2a23f4200/packages/ui/src/components/ui/page-layout.tsx#L405-L410).

### Medusa

Cache: `medusajs/medusa` at `655192c46c1884b688d92c0e5ce04d6b902eb4ca`.

- Button extends native button props and variant props. Children stay inherited; `className` is merged with variants. [Button props, lines 56–61](https://github.com/medusajs/medusa/blob/655192c46c1884b688d92c0e5ce04d6b902eb4ca/packages/design-system/ui/src/components/button/button.tsx#L56-L61), [render, lines 119–127](https://github.com/medusajs/medusa/blob/655192c46c1884b688d92c0e5ce04d6b902eb4ca/packages/design-system/ui/src/components/button/button.tsx#L119-L127).
- Table root, row, and cell use React HTML attributes directly, preserving optional children. This sample has no required-children or combined styling/children helper. [Table, lines 19–54](https://github.com/medusajs/medusa/blob/655192c46c1884b688d92c0e5ce04d6b902eb4ca/packages/design-system/ui/src/components/table/table.tsx#L19-L54).
- CommandBar provides a distinct example: its custom props extend `React.PropsWithChildren`, explicitly adding optional children to an otherwise custom interface. [CommandBar, lines 10–15](https://github.com/medusajs/medusa/blob/655192c46c1884b688d92c0e5ce04d6b902eb4ca/packages/design-system/ui/src/components/command-bar/command-bar.tsx#L10-L15).

### Vendure

Cache: `vendurehq/vendure` at `cccf0a72ec1b88a4e00ea3cffad4d30b35aaf7e7`.

- Dashboard Button inherits the imported `@vendure-io/ui` button's entire `ComponentProps` contract and only adapts `nativeButton` behavior. No children rewrite. [Button, lines 1–10](https://github.com/vendurehq/vendure/blob/cccf0a72ec1b88a4e00ea3cffad4d30b35aaf7e7/packages/dashboard/src/lib/components/ui/button.tsx#L1-L10).
- Input uses native `React.ComponentProps<'input'>` and class merging. Table is a re-export from the external UI package; this checkout does not itself establish that package's table prop definitions. [Input, lines 5–21](https://github.com/vendurehq/vendure/blob/cccf0a72ec1b88a4e00ea3cffad4d30b35aaf7e7/packages/dashboard/src/lib/components/ui/input.tsx#L5-L21), [Table re-export](https://github.com/vendurehq/vendure/blob/cccf0a72ec1b88a4e00ea3cffad4d30b35aaf7e7/packages/dashboard/src/lib/components/ui/table.tsx#L1-L10).

### Twenty

Cache: `twentyhq/twenty` at `bf102e43cd07bf1448a543ee7af3dbe274a817f4`.

- Button preserves Base UI props except three owned properties, picks anchor props separately, and adds its visual options. Input only replaces `size`. Neither redeclares children. [ButtonProps, lines 8–24](https://github.com/twentyhq/twenty/blob/bf102e43cd07bf1448a543ee7af3dbe274a817f4/packages/twenty-ui/src/primitives/input/Button/types/ButtonProps.ts#L8-L24), [InputProps, lines 5–8](https://github.com/twentyhq/twenty/blob/bf102e43cd07bf1448a543ee7af3dbe274a817f4/packages/twenty-ui/src/primitives/input/Input/types/InputProps.ts#L5-L8).
- IconButton deliberately replaces children and requires them, together with an accessible label. This is a specific stricter interface above the general button. [IconButtonProps, lines 8–28](https://github.com/twentyhq/twenty/blob/bf102e43cd07bf1448a543ee7af3dbe274a817f4/packages/twenty-ui/src/components/IconButton/types/IconButtonProps.ts#L8-L28).
- The samples are not perfectly uniform: CardContent explicitly redeclares optional children and className while also intersecting native div props. [CardContent, lines 6–12](https://github.com/twentyhq/twenty/blob/bf102e43cd07bf1448a543ee7af3dbe274a817f4/packages/twenty-ui/src/primitives/surfaces/CardContent/CardContent.tsx#L6-L12).
- Base UI styling is retained through `mergeClassNames`, which preserves a string or state callback. No children policy is mixed into that helper. [mergeClassNames, lines 4–18](https://github.com/twentyhq/twenty/blob/bf102e43cd07bf1448a543ee7af3dbe274a817f4/packages/twenty-ui/src/utilities/internal/mergeClassNames.ts#L4-L18).

## Additional reference samples

The coordinating agent inspected these cached references:

- **Executor**, `d27e6737edf010d1b4ce915668e3a42cf5358196`: native button props intersect variant props and local behavior options, without redeclaring children. [Button, lines 40–60](https://github.com/UsefulSoftwareCo/executor/blob/d27e6737edf010d1b4ce915668e3a42cf5358196/packages/react/src/components/button.tsx#L40-L60).
- **Element**, `0aaefe97f2ce87336eb2f2365974db7001381ebd`: generic owned props intersect native props after omitting owned keys; children are inherited. [AccessibleButton, lines 55–102](https://github.com/element-hq/element-web/blob/0aaefe97f2ce87336eb2f2365974db7001381ebd/apps/web/src/components/views/elements/AccessibleButton.tsx#L55-L102).
- **Tailscale**, `5f0cf87429dc93e9882f12ad2d97c5e00b6d8a15`: custom button props intersect `HTMLProps<HTMLButtonElement>`, retaining children. Input extends native input attributes and adds `inputClassName`. [Button, lines 8–47](https://github.com/tailscale/tailscale/blob/5f0cf87429dc93e9882f12ad2d97c5e00b6d8a15/client/web/src/ui/button.tsx#L8-L47), [Input, lines 7–12](https://github.com/tailscale/tailscale/blob/5f0cf87429dc93e9882f12ad2d97c5e00b6d8a15/client/web/src/ui/input.tsx#L7-L12).
- **Zero**, `7b1195c326d4bdb684e8f18dfa44bc24808bbafa`: an explicitly enumerated ButtonProps interface with optional children, className, and style. [Button, lines 12–23](https://github.com/rocicorp/mono/blob/7b1195c326d4bdb684e8f18dfa44bc24808bbafa/apps/zbugs/src/components/button.tsx#L12-L23).
- **Octo**, `ed89eb6402bd3e54c509eb1b85a3e86e165927d3`: extends native button attributes and redundantly declares optional children. [WKButton, lines 7–19](https://github.com/Mininglamp-OSS/octo-web/blob/ed89eb6402bd3e54c509eb1b85a3e86e165927d3/packages/dmworkbase/src/Components/WKButton/index.tsx#L7-L19).
- **OpenCode**, `fa86a3222707f02b8b9ee153f297d3b58566adea`: Solid, not React; button props extend Kobalte props plus picked native class, classList, and children. Useful evidence for independent composition, but not React children semantics. [Button, lines 5–11](https://github.com/anomalyco/opencode/blob/fa86a3222707f02b8b9ee153f297d3b58566adea/packages/ui/src/components/button.tsx#L5-L11).

## Implications for Recount

These are design inferences from the samples, not rules imposed by the reference projects:

1. Preserving the wrapped primitive's contract is the strongest recurring pattern. Local `Omit` is used when the wrapper actually owns a different contract, such as a visual size.
2. Required children are contextual, not a general primitive default. Maple's element-cloning trigger is a strong example of a reason to tighten children; Twenty's IconButton is another deliberate stricter interface.
3. Styling composition and children policy solve independent problems. The sampled runtime styling helpers preserve their styling mechanism without deciding whether children are required.
4. None of these sampled declarations establishes that Recount needs a family of combined `BasePropsWith...` helpers. A filtering `BaseProps<P>` that preserves children, intersected with standalone `StyleXProps` where implemented, fits the recurring inheritance/composition pattern.
5. Native input prop inheritance alone is not evidence that passing children to an input is valid at runtime. Void-element restrictions need separate consideration when defining Recount's own interface.
