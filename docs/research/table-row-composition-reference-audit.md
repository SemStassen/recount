# Table and row composition reference audit

## Scope and method

Investigated 2026-09-23. Question: how the repositories in `opencode.jsonc` compose tables/lists and clickable rows, especially rows containing separate actions. Read the locally cached repository source, not marketing descriptions. Links pin the inspected commits; these are cached snapshots, not a claim about today’s remote HEAD. This is a targeted audit of concrete examples, not an exhaustive inventory of each repository. No application implementation changes were made during this audit.

## Maple: the closest match

The infra `DataTable` exposes `Root`, `Head`, `Empty`, and `SkeletonRows`. It shares container/header/loading behavior while leaving real row JSX to feature callers. The source explicitly explains its move from mixed header/render-row slots toward ordinary children composition. [Compound data table](https://github.com/MapleTechLabs/maple/blob/d692e564913cc391cf8e6cdd105df2e2a23f4200/apps/web/src/components/infra/primitives/data-table.tsx)

Workload tables map their sorted data directly to router `Link` elements containing div cells, using shared row styling. They do not need a generic row renderer to support this. [Workload table](https://github.com/MapleTechLabs/maple/blob/d692e564913cc391cf8e6cdd105df2e2a23f4200/apps/web/src/components/infra/workload-table.tsx)

For dashboards with favorite/menu actions, `DashboardRow` instead uses a flex div containing the main content Link and a sibling action area. The actions are outside the link. This supports the interaction split used for Recount projects, but does not establish that our exact stretched-overlay implementation is necessary. [Dashboard row](https://github.com/MapleTechLabs/maple/blob/d692e564913cc391cf8e6cdd105df2e2a23f4200/apps/web/src/components/dashboard-builder/list/dashboard-list.tsx)

Maple also retains ordinary native table primitives, so its choice is contextual rather than a repository-wide ban on tables. [Native table primitives](https://github.com/MapleTechLabs/maple/blob/d692e564913cc391cf8e6cdd105df2e2a23f4200/packages/ui/src/components/ui/table.tsx)

## Hazel: React Aria owns row behavior

The shared Table/Header/Body/Row/Cell wrappers use React Aria Components. `TableRow` extends React Aria `RowProps<T>`, forwards them into `Row`, and composes dynamic columns through `Collection`. Hover styling is conditional on `href`, `onAction`, or multiple selection. Selection and drag cells are added centrally. This is a precedent for an explicit row interaction contract backed by an accessibility library, not evidence that a div with `role="row"` automatically gets link behavior. This finding is about the primitive; no concrete navigation consumer was established in this sample. [Table implementation](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/components/ui/table.tsx)

## OpenCode beta: a different kind of list

Its Solid `List<T>` is a searchable/selectable collection. `children(item)` renders item contents; `itemWrapper(item, node)` wraps an already-created button. The List owns keyboard handling, selection, filtering, and grouping. `itemWrapper` is not equivalent to Base UI’s root-replacing `render` prop and is not a reason to wrap the button in an anchor. [List implementation](https://github.com/anomalyco/opencode/blob/e5ecb5719de37759e06c57ff05ffc668e98f6f30/packages/ui/src/components/list.tsx)

## Zero / zbugs: feature-owned rows

The example app’s memoized `Row` is a div containing an `IssueLink`, separate label links, and a timestamp. Selection mode explicitly changes focusability, role, mouse handling, and keyboard behavior; the normal row is not just converted wholesale into an anchor. This demonstrates keeping domain-specific row behavior in a feature component rather than growing a generic table primitive. [Issue list and Row](https://github.com/rocicorp/mono/blob/05c1888797d702b456ecfa2a459260e48af7f1d2/apps/zbugs/src/pages/list/list-page.tsx)

## Other configured references

- **Executor:** the sampled UI package exports conventional native Table/Header/Body/Row/Cell wrappers. Its row primitive has hover styles and native `tr` props; there is no root-replacing `render`/`asChild` in that implementation. [Table primitives](https://github.com/UsefulSoftwareCo/executor/blob/d27e6737edf010d1b4ce915668e3a42cf5358196/packages/react/src/components/table.tsx)
- **Element:** its virtualized room-list item is a domain-specific view-model-driven component rendered through `Flex as="button"`, with room-open action, focus handling, and context menu. Useful for selection/workbench behavior, not a direct data-table prescription. [Room list item](https://github.com/element-hq/element-web/blob/c9cff69c74d5faa4606167863e066ef02c0bae0d/packages/shared-components/src/room-list/VirtualizedRoomListView/RoomListItemWrapper/RoomListItemView/RoomListItemView.tsx)
- **Octo:** the sampled shared `WKTable` delegates `columns` and `dataSource` to Semi UI’s Table. This is a configured table wrapper rather than the compound-row approach under discussion. [WKTable](https://github.com/Mininglamp-OSS/octo-web/blob/ed89eb6402bd3e54c509eb1b85a3e86e165927d3/packages/dmworkbase/src/Components/Table/index.tsx)
- **Tailscale:** the inspected subnet-router screen maps routes into flex divs with sibling status/action content. It is the embedded client web UI, not the hosted admin console. [Subnet router view](https://github.com/tailscale/tailscale/blob/610b05c58e8dff3c5ff12ffb35d68e4697216ed6/client/web/src/components/views/subnet-router-view.tsx)
- **Effect / Overseer:** these were lower-relevance references for this question. This audit draws no frontend table recommendation from them; Effect is the library reference and the cached Overseer app inventory exposes API code rather than a comparable table screen.

## Medusa — 6dd992c6033e026c288513bbe7f854c0b6418874

- Low-level `Table` is a native HTML table; `Table.Row`, `.Cell`, `.Header`, `.HeaderCell`, `.Body` are compound parts with native HTML attribute props. Row root is fixed `tr`, with no render/asChild customization. Header uses descendant CSS to suppress row hover, instead of a header-row variant. [table.tsx lines 7–102](https://github.com/medusajs/medusa/blob/6dd992c6033e026c288513bbe7f854c0b6418874/packages/design-system/ui/src/components/table/table.tsx#L7-L102).
- High-level `DataTable` is also compound, but its `DataTable.Table` owns header/body/row loops; it does not expose a high-level row part. [data-table.tsx](https://github.com/medusajs/medusa/blob/6dd992c6033e026c288513bbe7f854c0b6418874/packages/design-system/ui/src/blocks/data-table/data-table.tsx#L57).
- Row navigation is an `onRowClick` callback attached to `Table.Row`, not an anchor root. The default high-level table controls cells and calls column renderers. [data-table-table.tsx lines 515–530](https://github.com/medusajs/medusa/blob/6dd992c6033e026c288513bbe7f854c0b6418874/packages/design-system/ui/src/blocks/data-table/components/data-table-table.tsx#L515-L530).
- Action menu items call `stopPropagation` and then the action callback; menu trigger uses `asChild` to render an IconButton. [data-table-action-cell.tsx lines 34–79](https://github.com/medusajs/medusa/blob/6dd992c6033e026c288513bbe7f854c0b6418874/packages/design-system/ui/src/blocks/data-table/components/data-table-action-cell.tsx#L34-L79).
- Inference/tradeoff: good precedent for separating primitive composition from opinionated data orchestration. Its click callback alone does not give the row native anchor behavior (open-in-new-tab, copy-link, keyboard link semantics).

## Vendure — cccf0a72ec1b88a4e00ea3cffad4d30b35aaf7e7

- Dashboard exports Table/TableBody/TableCell/etc from external `@vendure-io/ui`; implementation of that external package is not in this inspected cache. [ui/table.tsx](https://github.com/vendurehq/vendure/blob/cccf0a72ec1b88a4e00ea3cffad4d30b35aaf7e7/packages/dashboard/src/lib/components/ui/table.tsx#L1-L10).
- DataTable owns header/body/row loops; ordinary rows use `TableRow`, draggable rows are a private `DraggableRow` helper. It customizes cells with TanStack column renderers. `table.options.meta.renderUtilityRow` only supplies content within a spanning cell; it does not replace the row root. [data-table.tsx lines 483–580](https://github.com/vendurehq/vendure/blob/cccf0a72ec1b88a4e00ea3cffad4d30b35aaf7e7/packages/dashboard/src/lib/components/data-table/data-table.tsx#L483-L580).
- Products render a `DetailPageButton` in the name cell. [products.tsx lines 43–55](https://github.com/vendurehq/vendure/blob/cccf0a72ec1b88a4e00ea3cffad4d30b35aaf7e7/packages/dashboard/src/app/routes/_authenticated/_products/products.tsx#L43-L55).
- `DetailPageButton` uses exactly `Button render={<Link ... />} variant="ghost"`, giving link composition at the cell-content boundary. There is no whole-row link in this example. [detail-page-button.tsx lines 33–57](https://github.com/vendurehq/vendure/blob/cccf0a72ec1b88a4e00ea3cffad4d30b35aaf7e7/packages/dashboard/src/lib/components/shared/detail-page-button.tsx#L33-L57).
- Inference/tradeoff: ordinary link in a cell keeps other actions independent and preserves link semantics, but doesn't offer a whole-row click target. Vendure supports render composition without applying it to every abstraction.

## Twenty — 5228b7fbb03a4304f117d99377cfe1e60d8e4ac7

- `RecordTableRow` composes independent `RecordTableRowCells` into either a static or draggable row shell. No render/asChild prop is exposed here; switching shells is an internal behavioral decision. [RecordTableRow.tsx](https://github.com/twentyhq/twenty/blob/5228b7fbb03a4304f117d99377cfe1e60d8e4ac7/packages/twenty-front/src/modules/object-record/record-table/record-table-row/components/RecordTableRow.tsx#L7-L41).
- Despite names `Tr`/`Table`, row root is a styled `div` with `display:flex` and relative positioning. [RecordTableRowDiv.tsx lines 4–16](https://github.com/twentyhq/twenty/blob/5228b7fbb03a4304f117d99377cfe1e60d8e4ac7/packages/twenty-front/src/modules/object-record/record-table/record-table-row/components/RecordTableRowDiv.tsx#L4-L16).
- `RecordTableTr` combines row context (record ID, navigation path, selection/read-only state), active/focus flags, and the row div; no anchor wraps the row. [RecordTableTr.tsx lines 52–87](https://github.com/twentyhq/twenty/blob/5228b7fbb03a4304f117d99377cfe1e60d8e4ac7/packages/twenty-front/src/modules/object-record/record-table/record-table-row/components/RecordTableTr.tsx#L52-L87).
- Table cell display click stops propagation and opens editable cell when allowed. Context menu is also cell-level. This is a richer editable grid, not simply a collection of navigation links. [RecordTableCellDisplayMode.tsx lines 22–39](https://github.com/twentyhq/twenty/blob/5228b7fbb03a4304f117d99377cfe1e60d8e4ac7/packages/twenty-front/src/modules/object-record/record-table/record-table-cell/components/RecordTableCellDisplayMode.tsx#L22-L39).
- Inference/tradeoff: strongest example of div rows and shell/cell separation, but domain-bound components and substantial interaction state make copying its abstraction wholesale unsuitable for a simple generic project list.

## Recommendation for Recount (inference)

1. Keep `List` / header / body / row / cell primitives separate from TanStack-aware table rendering. Maple and Medusa both make a useful distinction between primitive composition and application/data orchestration.
2. Keep `table.Content` as the convenient default, with `table.Header`, `table.Body`, and `table.Row` available when a feature needs control. This is our design choice, not an exact interface copied from all the references.
3. Keep project links separate from Delete controls. Maple provides the closest concrete interaction precedent. A stretched link is one implementation of a large target; a content link filling the main row area beside actions is another.
4. Treat `render` as an escape hatch, not a requirement on every component. Vendure demonstrates it at a Button-to-Link seam; the inspected Medusa/Vendure/Twenty high-level rows do not expose it. In particular, replacing a `role="row"` root with an anchor is not automatically equivalent to an accessible link: the inherited role and nested content still matter.
5. Keep domain-specific interaction policies in features until genuinely shared: links, selection, dragging, cell editing, and row activation are different behaviors. Twenty/Zero illustrate how those differences grow.
6. Neither a separate header-row component nor a header variant is a universal rule. Medusa suppresses hover through header-descendant styling; Hazel ties hover to interaction state. Our explicit header variant is a reasonable small contract.

This audit does not justify replacing Recount’s current implementation solely to match another repository. It does support the chosen composition direction and qualifies the earlier suggestion that arbitrary row-to-Link rendering should be the primary path.

## TanStack v9 usage follow-up

Checked the installed `@tanstack/react-table` 9.2.3 declarations and official React v9 docs. The [composable tables guide](https://tanstack.com/table/latest/docs/framework/react/guide/composable-tables) places shared configuration and reusable rendering in the app factory. The [context guide](https://tanstack.com/table/latest/docs/framework/react/guide/table-context) explains that context does not infer a provider's row-data type automatically.

Recount's immediate repetition came from manually mapping every project row solely to pass the same style. `Content` and `Body` now accept static `rowProps` for their default body rows:

```tsx
<table.AppTable>
  <table.Content label="Projects" rowProps={{ xstyle: styles.row }} />
</table.AppTable>
```

This is an application-level convenience, not a TanStack API. Header rendering, stable keys, cells, and the sorting subscription remain internal. Manual `Header` / `Body` / `Row` composition remains available for per-record customization; explicit row props preserve type inference. Shared row props exclude children, header variants, and refs. If custom children replace the default layout or rows, they own row configuration.

## Linear inspection and subsequent implementation choice

Inspected the signed-in Linear issue and project list DOM on 2026-09-23. Both use an anchor as the row root with CSS Grid inside; the project row contains native buttons and a checkbox. Opening an issue status menu did not navigate. No stretched-link span was present in the inspected project row. This records observable DOM and behavior, not Linear's unavailable component source or event implementation.

Following that inspection, the user explicitly chose Link-based rows. Projects now composes `table.Row` with `render={<Link ... />}` using the existing Base UI render mechanism. This supersedes the stretched-link implementation and the static-row-props project example above. `ListRow` owns undecorated link and visible keyboard-focus styling; its header variant remains non-hovering. The Delete handler prevents the click's default navigation and propagation before opening its dialog. The default `table.Content` renderer and explicit Header/Body/Row composition remain available. The previously discussed nested interactive HTML tradeoff remains; matching Linear's behavior does not remove it.
