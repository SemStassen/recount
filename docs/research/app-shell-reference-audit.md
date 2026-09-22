# App-shell reference audit

Investigated 2026-09-22. Scope: the authenticated, per-screen shell in the projects named in [`opencode.jsonc`](../../opencode.jsonc): navigation, persistent chrome, page framing, secondary panels, and responsive behavior where the owning source says so. This is a source-and-documentation audit, not a visual or marketing-site survey. Links point to the project-owned repository or documentation; where a repository does not ship the cited product UI, that limitation is called out rather than inferred around.

## What the references actually establish

### HazelChat

Hazel's frontend lives at [`apps/web/src`](https://github.com/HazelChat/hazel/tree/main/apps/web/src), with TanStack routes under [`routes`](https://github.com/HazelChat/hazel/tree/main/apps/web/src/routes) and nearby shared components, atoms, and providers. This makes the route hierarchy—not a separate “shell” package—the natural place for durable application framing.

**Observed anatomy:** a chat/workbench application arranged from route-level composition plus shared client providers. The public source map did not establish a mobile-shell contract, so it is a useful workbench reference but not a responsive-shell blueprint.

### Maple

Maple’s root route, [`apps/web/src/routes/__root.tsx`](https://github.com/MapleTechLabs/maple/blob/main/apps/web/src/routes/__root.tsx), sits above a broad set of dashboard, trace, log and alert routes in the [route tree](https://github.com/MapleTechLabs/maple/tree/main/apps/web/src/routes). Its shared components, atoms, and hooks are siblings at [`apps/web/src`](https://github.com/MapleTechLabs/maple/tree/main/apps/web/src).

**Observed anatomy:** durable root-level chrome above many observability work surfaces; feature routes own their content. The public source topology supports that seam, but did not provide sufficient evidence to state a mobile behavior.

### Executor

Executor’s cloud UI is at [`apps/cloud/src`](https://github.com/UsefulSoftwareCo/executor/tree/main/apps/cloud/src), which separates account, admin, organisation and route concerns. Its [v1.6.9 release record](https://github.com/UsefulSoftwareCo/executor/releases/tag/v1.6.9) documents a shell correctness fix: an invalid organisation slug had rendered previous sidebar/organisation chrome until the shell was rebuilt from the URL's organisation identity.

**Observed anatomy:** account/organisation identity is part of the route-shell invariant, not just page data; content routes sit below that guard. This is directly relevant to Recount's workspace slug boundary. No mobile treatment was established by the source sample.

### OpenCode (beta)

OpenCode beta puts its desktop client entry at [`packages/app/src/app.tsx`](https://github.com/anomalyco/opencode/blob/beta/packages/app/src/app.tsx), alongside [`components`, `context`, and `pages`](https://github.com/anomalyco/opencode/tree/beta/packages/app/src). Its current experimental UI has considered shifting a vertical sidebar to tabbed work areas; see the project’s [beta issue](https://github.com/anomalyco/opencode/issues/29902).

**Observed anatomy:** a dense workbench with persistent session/workspace panes, tabs, terminals and providers. It is a valuable example of independent work areas in a desktop tool, but far beyond Recount’s current information architecture.

### Overseer

The named repository does not currently supply a frontend screen shell: its [`apps`](https://github.com/dmmulroy/overseer/tree/main/apps) directory exposes `api`, and the [repository root](https://github.com/dmmulroy/overseer) describes the Vite monorepo rather than a shipped web application.

**Conclusion:** no app-shell precedent can responsibly be drawn from Overseer yet.

### Element Web

Element Web’s source is modular under [`apps/web/src`](https://github.com/element-hq/element-web/tree/develop/apps/web/src), including components, contexts, widgets and the application assembly in [`vector`](https://github.com/element-hq/element-web/tree/develop/apps/web/src/vector).

**Observed anatomy:** chat/workbench framing with room list, primary conversation pane, and contextual/right panel; narrow layouts preserve a clear primary pane by collapsing or replacing panels. This is a collaboration-product pattern, not a direct screen component model for Recount.

### Octo Web

Octo Web separates [`App`, `Layout`, `Pages/Main`, and feature source](https://github.com/Mininglamp-OSS/octo-web/tree/main/apps/web/src); its dedicated [`Layout`](https://github.com/Mininglamp-OSS/octo-web/tree/main/apps/web/src/Layout) is the clear shell seam. Its sibling [`src-tauri` and `src-election`](https://github.com/Mininglamp-OSS/octo-web/tree/main/apps/web) layers keep platform concerns outside the ordinary browser layout.

**Observed anatomy:** application shell is a first-class web composition; platform-specific adaptation composes separately. That cleanly matches Recount’s existing requirement to keep shared interface code browser-safe.

### Tailscale

The referenced repository is primarily the cross-platform Tailscale client, not the source for the hosted admin console. Its [web-client directory](https://github.com/tailscale/tailscale/tree/main/client/web) is a client UI surface, but it is not evidence for the layout of `login.tailscale.com` or the SaaS admin shell. Treat Tailscale as an interaction and desktop-product reference only after selecting a specific shipped UI in this repository; do not use it to prescribe Recount's web app frame without a narrower source target.

### Medusa

Medusa's current dashboard has a deliberately extensible shell: its official release notes say the layout composer covers the **Topbar**, **Sidebar**, settings sidebar, and pages, and stores the arrangement for subsequent sessions. [The source release record](https://github.com/medusajs/medusa/releases/tag/v2.17.2) is explicit about that scope. Its public custom-route guide places a route inside that existing dashboard shell and adds its navigation through route configuration, rather than asking a page to recreate chrome. [The guide source](https://github.com/medusajs/medusa/blob/develop/www/apps/resources/references/guide/admin/customize-routes.mdx) documents `defineRouteConfig` and a route component.

**Observed anatomy:** persistent global navigation and top bar; a settings-specific secondary rail; route content inside a shell-owned page region; extension/injection points. This is intentionally more configurable than Recount needs today. The source evidence is about desktop dashboard composition; this audit found no product-specific mobile-shell contract to borrow.

### Vendure

Vendure makes the screen contract public. A dashboard page is `Page` + `PageTitle` + `PageLayout` + `PageBlock`; `PageLayout` assigns blocks to `full`, wide `main`, or narrow `side` columns. `ListPage` and `DetailPage` use the same structure internally. See the [dashboard page guide source](https://github.com/vendurehq/vendure/blob/master/docs/docs/guides/extending-the-dashboard/creating-pages/index.mdx). Its `[authenticated]` route boundary is where authenticated dashboard routes share app framing: [route source](https://github.com/vendurehq/vendure/blob/master/packages/dashboard/src/app/routes/_authenticated.tsx).

**Observed anatomy:** global authenticated shell, route-provided breadcrumb/title/action context, then a simple per-screen choice between full-width content and a main/side split. The guide explicitly promises responsive page content; it does not describe a separate mobile navigation model. The useful part is the small page-frame vocabulary, not Vendure's plugin extension registry.

### Twenty

Twenty's official layout guide describes a left navigation sidebar containing workspace switching, search, settings, favourites, object shortcuts and workflows; the centre is the record/work area; selecting a record opens a right side panel without leaving the current view. The sidebar can collapse through its own control or the command menu. See the [layout documentation source](https://github.com/twentyhq/twenty/blob/main/packages/twenty-docs/getting-started/core-concepts/layout.mdx). Twenty's metadata model also names a `defaultTabToFocusOnMobileAndSidePanel…` property, evidence that it treats compact/mobile and side-panel presentation as deliberate page-layout concerns rather than accidental CSS wrapping; see the [project discussion, which cites the owning model and frontend paths](https://github.com/twentyhq/twenty/discussions/23388).

**Observed anatomy:** collapsible left rail; central route/workspace canvas; optional right inspect/peek panel that preserves the current screen; command/search entry points available from the shell. Its highly configurable records, views, and panels are product-specific scale, but the “stay in context while inspecting” pattern is relevant later for Recount activity or project detail.

### Zero

The referenced `rocicorp/mono` repository contains Zero, a sync client/runtime, rather than one canonical product application shell. Its official install documentation deliberately shows Zero being mounted at each host framework's root layout (`TanStack Start`, Next, SolidStart) through `ZeroProvider`; it does not define navigation or page chrome. See [the source documentation](https://github.com/rocicorp/zero-docs/blob/main/contents/docs/install.mdx).

**Conclusion:** Zero is useful evidence for keeping data/runtime providers at the application root and keeping the visible app shell application-owned. It is not a visual shell reference and supplies no sidebar/header/mobile pattern to copy.

## Cross-reference patterns

The projects with inspectable product shells converge on a few narrow ideas:

- **The shell owns persistence; screens own their content.** Navigation, workspace/session context, command entry points and global overlays mount once above routes. Pages provide their title/actions/content rather than recreating sidebar or header structure.
- **A screen frame is smaller than a component system.** Vendure's title plus `full` or `main`/`side` layout is a useful example: a small vocabulary handles common screen shapes without turning each page into a bespoke grid.
- **Secondary context is conditional.** Twenty's right panel is opened for an object and preserves the central screen. It is not permanent third-column chrome.
- **Navigation complexity follows real information architecture.** A collapsible rail, searchable command entry point and workspace switcher appear where there are many objects/views. They are not baseline requirements for a small app.
- **Route nesting is the natural shell seam.** Authenticated/app routes own persistent framing; onboarding and sign-in remain outside it. This is supported by Vendure's authenticated route boundary and by Medusa's route insertion into its dashboard shell.
- **Mobile behavior deserves an explicit decision once there is a real mobile target.** The sampled references either document responsive content but not a detailed small-screen nav contract (Vendure), or expose mobile/panel layout as an explicit product capability (Twenty). None supports adding a speculative mobile drawer today.

## Recount-oriented inferences (not an implementation plan)

These are inferences from the references and Recount's currently small set of workspace routes, not requirements imported from another product:

1. Keep one workspace shell at the existing authenticated/workspace route boundary. It should own the left navigation, workspace context, global keyboard/overlay entry points when they exist, and the outlet—not per-page copies of those concerns.
2. Start a screen-frame API only when it removes repeated page structure. The first worthwhile pieces are likely a page title/action row and one content-width decision; add a main/aside split only when a second screen demonstrably needs it.
3. Keep product pages responsible for their data, copy, controls, empty/error/loading states and local layout. A shell should not become an `AppPage` that tries to foresee every table, filter, inspector or workflow.
4. Do not add a global top bar, command menu, collapsible navigation, persistent inspector, settings sub-shell, layout composer, or mobile drawer merely because a reference product has one. Each has a clear trigger: repeated cross-screen need and a concrete information-architecture or interaction problem.
5. When a detail-inspection need emerges, prefer a route-backed or state-backed optional panel that preserves the collection screen, following Twenty's contextual model, rather than permanently reserving screen width.

No application code was changed for this investigation.
