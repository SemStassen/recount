# Geist primitive audit

Reviewed against the [Vercel Geist component index](https://vercel.com/geist/stack). The comparison is about product needs, not component-count parity. Recount keeps Base UI for behavior, StyleX for styling, and its existing orange brand color.

## Ownership

- `@recount/ui` contains composable, product-neutral primitives. A primitive may assemble accessibility or positioning mechanics—such as a dialog portal and backdrop—but must not decide the product's copy, actions, or information hierarchy.
- `@recount/interface` contains a named `App…` composition only after it is a complete, repeated Recount pattern. `AppEmptyState` is the current example.
- Do not create `App…` wrappers for a single part of a larger composition. For example, use `DialogHeader` directly with `DialogBody` and `DialogFooter`.
- Reintroduce a removed primitive when a concrete screen needs it. Base UI makes that cheaper than maintaining a speculative public interface.

### Deciding where a composition belongs

Composition alone is not an ownership boundary. Keep a composition in `@recount/ui` when it hides generic UI mechanics or establishes a product-neutral convention that any screen can use unchanged. Move it to `@recount/interface` only when it expresses a complete, repeated Recount decision: known information hierarchy, copy, actions, and outcome.

Use the deletion test when unsure. If deleting a module would make portal structure, positioning, accessibility wiring, or standard layout reappear across callers, it earns its place in `@recount/ui`. If it would make one concrete Recount flow reappear, it belongs with that feature or, once repeated, in `@recount/interface`.

| Module family | Owner | Reason |
| --- | --- | --- |
| `DialogContent`, `DialogHeader`, `DialogBody`, `DialogFooter` | `@recount/ui` | They hide generic dialog mechanics and establish the standard dialog anatomy; they do not know the feature, copy, or action. |
| `ComboboxContent`, `SelectContent` | `@recount/ui` | They hide the generic portal, positioning, popup, and list structure. |
| `Field`, `InputGroup`, `Form` | `@recount/ui` | They provide generic form semantics and control composition. |
| `Switch` | `@recount/ui` | It includes the standard thumb as generic control anatomy. |
| `Empty` parts | `@recount/ui` | They provide flexible, product-neutral empty-state anatomy. |
| `AppEmptyState` | `@recount/interface` | It is the repeated Recount shorthand for a complete empty-state presentation. |
| Create/delete project and integration dialogs | feature modules | They encode a concrete workflow, domain copy, mutation state, and outcome. |

`AppSelect` is intentionally not introduced yet. The only current select is the theme control, whose icon-bearing items need the existing compositional `Select` interface. Add an `AppSelect` only after multiple screens share a complete, simpler select pattern (for example, label/value options with the same trigger, selection indicator, and empty behavior) without needing escape hatches that mirror `Select`.

## Available now

| Geist primitive | Recount equivalent |
| --- | --- |
| Button | `Button` |
| Combobox | `Combobox` |
| Empty State | Composable `Empty` parts; `AppEmptyState` is the common Recount composition. |
| Input | `Input` and `InputGroup` |
| Modal | `Dialog` |
| Select | `Select` |
| Spinner | `Spinner` |
| Status Dot | `StatusDot` |
| Switch | `Switch` with an internal thumb |
| Table | `Table` |

## Add when a feature requires it

| Geist primitive | Trigger |
| --- | --- |
| Avatar | People or workspace identity appears in product UI. |
| Badge / Pill | A repeated compact label or state needs one. |
| Calendar | A date-range editing or filtering flow needs one. |
| Checkbox / Radio / Toggle | A form requires that exact control. |
| Choicebox | A settings flow needs descriptive, large choices. |
| Collapse | A screen needs progressive disclosure. |
| Command Menu / Keyboard Input | Recount has enough actions to justify a keyboard workflow. |
| Context Card / Context Menu / Menu / Preview Card | An object gains contextual actions or a rich hover preview. |
| Description / Entity | Repeated key-value metadata or entity references emerge. |
| Destructive Action Modal | A destructive operation needs stronger confirmation than the current dialog. |
| Drawer / Sheet | A secondary mobile or focused workflow needs an edge surface. |
| Error / Note / Feedback | Several screens converge on the same feedback presentation. |
| Gauge / Progress | A measurable long-running process or bounded value appears. |
| MiddleTruncate | Long identifiers demonstrably damage layouts. |
| Multi Select | Filtering or assignment needs multiple values. |
| Pagination / Show more | A collection exceeds the current loading model. |
| Scroller | Custom scroll behavior is required. |
| Skeleton | Stable loading geometry makes it more useful than a spinner. |
| Slider | A continuous numeric setting is introduced. |
| Tabs | A screen needs peer views sharing one context. |
| Textarea | A multi-line input is added. |
| Theme Switcher | Theme state and persistence are fully wired. |
| Toast | Product feedback needs transient, non-blocking messages. |
| Tooltip | An icon-only or unfamiliar control needs concise clarification. |

## Unnecessary for Recount

| Geist primitive | Reason |
| --- | --- |
| Book | Marketing/content-publishing presentation. |
| Browser / Phone | Decorative device mockups. |
| Code Block / Snippet | No code-authoring or documentation flow. |
| Grid / Material | Layout and surfaces are simpler as local styles. |
| Loading Dots | Duplicates `Spinner`. |
| Project Banner | Specialized Vercel/deployment concept. |
| Relative Time Card | Compose relative-time text locally if it becomes useful. |

## Visual direction

- Neutral hover and selected states; orange remains for primary actions, focus, and meaningful emphasis.
- Crisp borders and restrained shadows on white or near-black popup surfaces.
- Compact controls, consistent radii, and start-aligned popups.
- Semantic status colors always appear beside text; color is never the only cue.
