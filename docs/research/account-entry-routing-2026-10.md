# Account entry, onboarding, and invitation routing

Date: 2026-10-13. Question: which patterns in the repositories referenced by `opencode.jsonc` should inform Recount's login, profile setup, workspace setup, public invitation, and return-navigation flow?

This is external evidence and a proposal, not implementation policy. No production code was changed for this investigation. Source inspection does not establish that upstream tests pass or that deployed behavior matches every inspected branch.

## Closest references

### Hazel: public join page, authenticated application, separate setup flows

Inspected `HazelChat/hazel` at `7a0865ff300356a8036514378bcf213e149ca491`.

- The public `/join/$slug` route is outside `_app`. It queries public organization details, displays the organization, and offers Sign in to Join to anonymous visitors. Login explicitly carries a return destination back to the join page. A signed-in visitor gets a separate Join Workspace action. This is a public-link join flow, not evidence that Hazel's email-targeted invitations have identical admission rules. [Join page](https://github.com/HazelChat/hazel/blob/7a0865ff300356a8036514378bcf213e149ca491/apps/web/src/routes/join/%24slug.tsx).
- `_app` owns the shared login gate and authenticated shell. It captures pathname, search, and hash. Pending Clerk tasks are deliberately treated as signed in so users can reach setup routes; a source comment documents a previous sign-in loop. [Application layout](https://github.com/HazelChat/hazel/blob/7a0865ff300356a8036514378bcf213e149ca491/apps/web/src/routes/_app/layout.tsx).
- The app index decides whether to send the user to onboarding, a specific organization, organization-slug setup, or organization selection. This concentrates default-entry decisions rather than expressing every readiness state as another pathless directory. This is an index-route decision; it does not prove that every deep link traverses the same onboarding checks. [App index](https://github.com/HazelChat/hazel/blob/7a0865ff300356a8036514378bcf213e149ca491/apps/web/src/routes/_app/index.tsx).
- Account onboarding and organization availability are distinct. An onboarded user with no memberships reaches organization selection, whose empty state offers organization creation. The source records that redirecting such users back to onboarding previously caused a loop. The onboarding finalizer no longer requires an organization. [Organization selection](https://github.com/HazelChat/hazel/blob/7a0865ff300356a8036514378bcf213e149ca491/apps/web/src/routes/_app/select-organization/index.tsx), [onboarding workflow](https://github.com/HazelChat/hazel/blob/7a0865ff300356a8036514378bcf213e149ca491/apps/web/src/hooks/use-onboarding.ts).
- A shared login helper carries the return path, and Clerk sign-in supplies the same fallback for sign-in and sign-up. Onboarding completion instead redirects to an organization or `/`; these files do not demonstrate full preservation of an arbitrary deep link through every onboarding step. [Auth helper](https://github.com/HazelChat/hazel/blob/7a0865ff300356a8036514378bcf213e149ca491/apps/web/src/lib/auth.tsx), [sign-in](https://github.com/HazelChat/hazel/blob/7a0865ff300356a8036514378bcf213e149ca491/apps/web/src/routes/sign-in/%24.tsx), [onboarding page](https://github.com/HazelChat/hazel/blob/7a0865ff300356a8036514378bcf213e149ca491/apps/web/src/routes/_app/onboarding/index.tsx).

**Lesson for Recount:** public invitation presentation is not an authenticated application shell. Account setup and workspace creation should not be conflated. Borrow these separations, not Hazel's complete Clerk/onboarding machinery or its redirect omissions.

### Maple: shallow routes and centralized access decisions

Inspected `MapleTechLabs/maple` at `92aede067dd938d0fafcfbd5a5d004e826d038ff`.

- The root `beforeLoad` checks whether a path is public; otherwise it requires authentication and an active organization, redirecting to sign-in or organization selection with the requested path/search. Additional root-render checks handle plan and region readiness. This is centralized policy, not a chain of `_ready` directories. [Root](https://github.com/MapleTechLabs/maple/blob/92aede067dd938d0fafcfbd5a5d004e826d038ff/apps/web/src/routes/__root.tsx).
- A separate public-routes module classifies exact paths, parameterized public prefixes, organization-independent surfaces, and surfaces without app chrome. Its comments describe previously duplicated classifications drifting apart. Public access, absence of workspace dependency, and visual shell choice are treated as different properties. [Public-route policy](https://github.com/MapleTechLabs/maple/blob/92aede067dd938d0fafcfbd5a5d004e826d038ff/apps/web/src/lib/public-routes.ts).
- Organization selection is reachable without an active organization. It offers selection/creation, redirects anonymous users to sign-in, and resumes the destination once an organization exists. [Organization-required page](https://github.com/MapleTechLabs/maple/blob/92aede067dd938d0fafcfbd5a5d004e826d038ff/apps/web/src/routes/org-required.tsx).
- Login and sign-up validate local destinations using a shared sanitizer. Sign-up defaults to quick-start only when no explicit destination exists. The root has parallel redirect logic and a URL splitter that does not separately preserve hashes; this is useful evidence, not a model to copy wholesale. [Sign-in](https://github.com/MapleTechLabs/maple/blob/92aede067dd938d0fafcfbd5a5d004e826d038ff/apps/web/src/routes/sign-in.tsx), [sign-up](https://github.com/MapleTechLabs/maple/blob/92aede067dd938d0fafcfbd5a5d004e826d038ff/apps/web/src/routes/sign-up.tsx), [URL splitter](https://github.com/MapleTechLabs/maple/blob/92aede067dd938d0fafcfbd5a5d004e826d038ff/apps/web/src/lib/redirect-utils.ts).

**Lesson for Recount:** one shared access policy can avoid excessive physical nesting. Keep the policy small; Maple's region/billing machinery is not warranted here. Root validation does not require root to automatically consume redirect parameters.

### Executor: setup outside organization scope, shared safe return URLs

Inspected `UsefulSoftwareCo/executor` at `906bee5efc9b2bfc0d9341cd471a701314136144`.

- Its virtual route definition separates organization-scoped app routes from bare login, create-organization, and setup routes. This reflects real execution scope, not abstract readiness terminology. [Route definition](https://github.com/UsefulSoftwareCo/executor/blob/906bee5efc9b2bfc0d9341cd471a701314136144/apps/cloud/tsr.routes.ts).
- A root `AuthGate` distinguishes public routes, setup routes, unauthenticated/loading sessions, authenticated sessions without organizations, and requested organization access. An inaccessible named organization is not simply treated as a reason to create a new organization. Its server document gate has related redirect logic; Recount's client router is not that server layer. [Root gate](https://github.com/UsefulSoftwareCo/executor/blob/906bee5efc9b2bfc0d9341cd471a701314136144/apps/cloud/src/routes/__root.tsx), [document gate](https://github.com/UsefulSoftwareCo/executor/blob/906bee5efc9b2bfc0d9341cd471a701314136144/apps/cloud/src/auth/doc-gate.ts).
- Shared route classifications prevent the server and client from disagreeing about public/setup exceptions. [Route classifications](https://github.com/UsefulSoftwareCo/executor/blob/906bee5efc9b2bfc0d9341cd471a701314136144/apps/cloud/src/auth/route-paths.ts).
- The create-organization screen also presents pending invitations, rather than assuming an organization-less user must create their own organization. [Create/join page](https://github.com/UsefulSoftwareCo/executor/blob/906bee5efc9b2bfc0d9341cd471a701314136144/apps/cloud/src/web/pages/create-org.tsx).
- Its shared return helper rejects absolute/protocol-relative destinations, backslashes and control characters, checks parsed origin and normalized paths, and preserves path/search/hash. It additionally disallows most API destinations, a product-specific rule. [Return helper](https://github.com/UsefulSoftwareCo/executor/blob/906bee5efc9b2bfc0d9341cd471a701314136144/apps/cloud/src/auth/return-to.ts).

**Lesson for Recount:** share destination validation and separate account identity from workspace scope. Never make accepting an invitation depend on first creating a workspace.

### Plane: explicit page categories, public lookup and protected admission

Inspected `makeplane/plane` at `bab49bb978ccb56af1d78dec6c6d54dfe8d03c1c`.

- Its route configuration places auth, onboarding, workspace creation, pending invitations, and public invitation pages outside the workspace application branch. A shared authentication wrapper distinguishes public, onboarding, and authenticated page categories; the workspace layout additionally checks workspace access. Current registration uses React Router despite Next-style filenames. [Route configuration](https://github.com/makeplane/plane/blob/bab49bb978ccb56af1d78dec6c6d54dfe8d03c1c/apps/web/app/routes/core.ts), [authentication wrapper](https://github.com/makeplane/plane/blob/bab49bb978ccb56af1d78dec6c6d54dfe8d03c1c/apps/web/lib/wrappers/authentication-wrapper.tsx).
- The invitation page is public, but its Accept action directly posts without first arranging authentication. The backend allows public details and explicitly requires a matching token, authenticated session, and matching email for acceptance. This validates the public-read/protected-write split, but the anonymous frontend action is a discontinuity to avoid copying. [Invitation page](https://github.com/makeplane/plane/blob/bab49bb978ccb56af1d78dec6c6d54dfe8d03c1c/apps/web/app/%28all%29/workspace-invitations/page.tsx), [admission endpoint](https://github.com/makeplane/plane/blob/bab49bb978ccb56af1d78dec6c6d54dfe8d03c1c/apps/api/plane/app/views/workspace/invite.py#L136-L233).
- Profile collection precedes the onboarding join/create choice. Pending invitations default that choice toward joining; joining does not require the creator's team-invitation branch. [Onboarding transitions](https://github.com/makeplane/plane/blob/bab49bb978ccb56af1d78dec6c6d54dfe8d03c1c/apps/web/components/onboarding/root.tsx), [create/join choice](https://github.com/makeplane/plane/blob/bab49bb978ccb56af1d78dec6c6d54dfe8d03c1c/apps/web/components/onboarding/steps/workspace/root.tsx).
- Its `next_path` mechanism is not complete preservation through onboarding: the anonymous redirect captures pathname only, and onboarding redirects omit the continuation. Recount should retain its full URL instead. [Authentication wrapper](https://github.com/makeplane/plane/blob/bab49bb978ccb56af1d78dec6c6d54dfe8d03c1c/apps/web/lib/wrappers/authentication-wrapper.tsx).

### Twenty: centralized onboarding decisions with full continuation

Inspected `twentyhq/twenty` at `6fc4db5762ce4bd585322bbb42474209b8b372b4`.

- Invitation routes and signin/signup render the same authentication page, with workspace lookup from an invitation hash. This differs from Recount's requirement for a standalone public invitation presentation. Existing-workspace admission and creating a new workspace are separate server workflows. The frontend also checks account existence; Recount deliberately does not expose that flag. [Root route tree](https://github.com/twentyhq/twenty/blob/6fc4db5762ce4bd585322bbb42474209b8b372b4/packages/twenty-front/src/modules/app/hooks/useCreateRootAppRouter.tsx), [auth branching](https://github.com/twentyhq/twenty/blob/6fc4db5762ce4bd585322bbb42474209b8b372b4/packages/twenty-front/src/modules/auth/sign-in-up/hooks/useSignInUp.ts), [server admission](https://github.com/twentyhq/twenty/blob/6fc4db5762ce4bd585322bbb42474209b8b372b4/packages/twenty-server/src/engine/core-modules/auth/services/sign-in-up.service.ts#L181-L369).
- Auth and onboarding redirects are centralized in a destination-decision hook executed by a page-change effect, separate from visual layouts. It gates session/workspace/activation/profile and further onboarding stages. This is evidence for concentrating decisions, not a recommendation to replace Recount's TanStack `beforeLoad` guards with render effects. [Workspace route tree](https://github.com/twentyhq/twenty/blob/6fc4db5762ce4bd585322bbb42474209b8b372b4/packages/twenty-front/src/modules/app/hooks/useCreateWorkspaceAppRouter.tsx), [destination decision](https://github.com/twentyhq/twenty/blob/6fc4db5762ce4bd585322bbb42474209b8b372b4/packages/twenty-front/src/modules/app/hooks/usePageChangeEffectNavigateLocation.ts).
- Deep-link continuation includes pathname, search, and hash. Internal destinations are validated and auth/onboarding/reset-password prefixes excluded. Onboarding takes precedence; saved/query continuation is resolved before default home afterward, and saved state is cleared when consumed. [Deep-link redirect](https://github.com/twentyhq/twenty/blob/6fc4db5762ce4bd585322bbb42474209b8b372b4/packages/twenty-front/src/modules/app/components/RootDeepLinkRedirect.tsx), [return validation](https://github.com/twentyhq/twenty/blob/6fc4db5762ce4bd585322bbb42474209b8b372b4/packages/twenty-front/src/modules/auth/utils/isValidReturnToPath.ts), [page-change effect](https://github.com/twentyhq/twenty/blob/6fc4db5762ce4bd585322bbb42474209b8b372b4/packages/twenty-front/src/modules/app/effect-components/PageChangeEffect.tsx).
- Twenty admits a new invited workspace member before collecting the profile; its profile page requires a membership ID. Recount currently needs the profile name before creating membership. Do not infer that adopting its frontend separation means changing Recount's admission ordering. [Profile page](https://github.com/twentyhq/twenty/blob/6fc4db5762ce4bd585322bbb42474209b8b372b4/packages/twenty-front/src/pages/onboarding/CreateProfile.tsx).

**Lesson for Recount:** preserve the full continuation through every prerequisite and consume it only after completion. Keep invite admission separate from workspace creation. Profile-before-membership is a local policy choice, not a universal upstream convention.

### Rat Stack: no comparable workspace-entry flow established

Quick inspection at `eaea2dc188539ce86ab6f5c8349bd8c2363bef87` found Better Auth configuration and session-to-actor RPC middleware, but did not establish a comparable invitation/onboarding/return-navigation flow. It should not justify the route design. [Auth options](https://github.com/joelhooks/rat-stack/blob/eaea2dc188539ce86ab6f5c8349bd8c2363bef87/packages/auth/src/auth-options.ts), [session middleware](https://github.com/joelhooks/rat-stack/blob/eaea2dc188539ce86ab6f5c8349bd8c2363bef87/packages/auth/src/current-person-middleware.ts).

## Recount implications

The inspected sources do not establish one universal best route tree. They support common separations:

1. Public invitation/share presentation versus authenticated execution.
2. Authentication versus completing account data.
3. Account completion versus creating/selecting/joining a workspace.
4. Named-workspace access versus having any workspace.
5. Access policy versus visual shells.
6. A preserved, validated destination versus a default onboarding/home destination.

Recount's conditional `_profileReady` wrapper mixes public presentation and an authenticated readiness guarantee. Renaming it describes its condition more honestly, but does not resolve the mixed responsibility. A shallower tree with a cohesive access policy or a straightforward authenticated layout is better supported by these references than adding further readiness directories.

A candidate structure is public login/signup/invitation routes, one authenticated subtree containing account setup and workspace creation, and a workspace-scoped subtree for the application. A shared account-entry policy owns profile/setup decisions and their exemptions rather than encoding each state in another directory. This combines Hazel's public/authenticated separation with Maple/Executor's centralized entry decisions; it is a proposed synthesis, not a claim that any one reference implements this exact tree.

Decisions still needed before replacing the trial structure:

- Is profile completion a universal post-login prerequisite, or required only before protected actions/app use? The references differ; public invitation presentation itself does not require a profile.
- Should a signed-in user with an incomplete profile see an invalid/revoked/wrong-account invitation before being sent to setup? A global conditional profile gate currently prevents that.
- Should workspace-less users without an explicit destination see create-workspace directly or a create/join chooser? Executor supports the latter; introducing it is additional product work, not required by a routing cleanup.

Keep the existing backend verified-email admission rules and the runtime/client seam regardless of the frontend choice. No upstream auth provider, task state machine, or virtual-route dependency is required merely to simplify these routes.
