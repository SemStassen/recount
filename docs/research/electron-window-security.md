# Simple Electron window security

Date: 2026-10-02. Question: what small, explicit policy should protect Recount's main window while preserving dev-server reloads and external links?

Status: dated primary-source research and recommendations, not newly adopted implementation policy. No application code was changed. No Screenpipe sources were consulted.

## Official Electron guidance

- **Renderer isolation:** Electron recommends disabling Node integration, enabling context isolation, and enabling sandboxing. Keep these explicit rather than relying on version-dependent defaults. [Security checklist, items 2–4](https://www.electronjs.org/docs/latest/tutorial/security#2-do-not-enable-nodejs-integration-for-remote-content)
- **Navigation:** prevent navigation outright when unnecessary; otherwise parse URLs and compare their `origin` to the intended origin. Electron explicitly warns that string-prefix checks can accept attacker-controlled lookalike hosts. [Item 13 and its origin-comparison example](https://www.electronjs.org/docs/latest/tutorial/security#13-disable-or-limit-navigation)
- **Pop-ups:** install `setWindowOpenHandler`, always return `{ action: 'deny' }` when extra windows are unnecessary, and only dispatch an external URL after a safety check. The official example uses this combination. [Item 14](https://www.electronjs.org/docs/latest/tutorial/security#14-disable-or-limit-creation-of-new-windows)
- **External dispatch:** `shell.openExternal` invokes the OS-associated application for a URI. Electron warns that passing untrusted content without validation can compromise the host; the docs do **not** declare an arbitrary HTTP(S)/mailto scheme allowlist universally safe. [Item 15](https://www.electronjs.org/docs/latest/tutorial/security#15-do-not-use-shellopenexternal-with-untrusted-content)
- **Permissions:** Electron's security guide says requests are automatically approved without a custom handler. Its API docs explicitly require **both** `setPermissionRequestHandler` and `setPermissionCheckHandler` for complete permission handling: many APIs check first and request only if the check is denied. [Item 5](https://www.electronjs.org/docs/latest/tutorial/security#5-handle-session-permission-requests-from-remote-content), [request handler](https://www.electronjs.org/docs/latest/api/session#sessetpermissionrequesthandlerhandler), [check handler](https://www.electronjs.org/docs/latest/api/session#sessetpermissioncheckhandlerhandler)

## Observed open-source implementations

These are source observations at fixed revisions, not claims that either application's entire security model was audited or should be copied.

### Signal Desktop

Revision: `832279c26138f2ea47c6bb7d6b9f7e0f80eb9e96`.

- `handleCommonWindowEvents` prevents every `will-navigate`, dispatches the target through `handleUrl`, and uses the same dispatcher for requested pop-ups while returning `deny`. `handleUrl` handles Signal routes separately and calls `shell.openExternal` only for parsed HTTP(S) targets when its `SIGNAL_ENABLE_HTTP` dev flag is not set. This is a concrete **deny in-app / dispatch externally** pattern, not a same-origin dev-navigation example. [Source: `app/main.main.ts`, lines 513–553](https://github.com/signalapp/Signal-Desktop/blob/832279c26138f2ea47c6bb7d6b9f7e0f80eb9e96/app/main.main.ts#L513-L553)
- An app-wide `web-contents-created` listener denies window creation and prevents webview attachment as a baseline. [Source, lines 2734–2743](https://github.com/signalapp/Signal-Desktop/blob/832279c26138f2ea47c6bb7d6b9f7e0f80eb9e96/app/main.main.ts#L2734-L2743)
- Do not generalize its preferences into a recommended template: this revision's main window explicitly sets `sandbox: false`, despite disabling Node integration and enabling context isolation outside tests. Recount should retain its stronger sandbox setting. [Source, lines 722–731](https://github.com/signalapp/Signal-Desktop/blob/832279c26138f2ea47c6bb7d6b9f7e0f80eb9e96/app/main.main.ts#L722-L731)

### VS Code

Revision: `261d41b4cc914eced6408665704d7742c473a5f6`.

- The main-process app prevents `will-navigate` except for identified integrated-browser views. Its pop-up handler allows `about:blank` auxiliary windows with controlled options, but delegates other URLs to its native-host service and denies the Electron window. These are product-specific exceptions, unnecessary for Recount's proposed one-window policy. [Source: `app.ts`, lines 582–615](https://github.com/microsoft/vscode/blob/261d41b4cc914eced6408665704d7742c473a5f6/src/vs/code/electron-main/app.ts#L582-L615)
- It installs **both** permission handlers, recognizes webview/core callers, grants permissions from explicit sets, and otherwise denies. This corroborates the two-handler structure, not a blanket-deny policy. [Source, lines 281–299](https://github.com/microsoft/vscode/blob/261d41b4cc914eced6408665704d7742c473a5f6/src/vs/code/electron-main/app.ts#L281-L299)
- Its native-host opener distinguishes HTTP(S) for browser selection but dispatches other schemes through the shell too. This observed path is **not** evidence of a narrow external-scheme allowlist and should not be copied as Recount's validation rule. [Source: `nativeHostMainService.ts`, lines 673–732](https://github.com/microsoft/vscode/blob/261d41b4cc914eced6408665704d7742c473a5f6/src/vs/platform/native/electron-main/nativeHostMainService.ts#L673-L732)

## Recount's inspected state

Local observations from the initial inspection, before the accompanying simplification and hardening changes:

- [main-window.ts](../../apps/desktop/src/desktop/main/main-window.ts) explicitly sets `sandbox: true`, `contextIsolation: true`, and `nodeIntegration: false`; installs security handlers before loading; loads `VITE_DEV_SERVER_URL` when nonempty, otherwise bundled HTML; and catches/logs external-open failures.
- [window-security.ts](../../apps/desktop/src/desktop/main/window-security.ts) parses external URLs and permits only `http:`, `https:`, and `mailto:`. It denies all pop-ups and dispatches permitted targets externally. Its main-frame navigation handler allows only HTTP(S) targets whose parsed origin matches the configured development origin; all others are prevented, with permitted external targets dispatched.
- That file denies permission **requests**, but does not install a permission **check** handler. Neither inspected file handles `will-redirect`. The environment variable, rather than an explicit packaged/development gate, selects dev loading and the navigation exception.

The accompanying implementation subsequently added the permission check denial and an `app.isPackaged` gate for dev loading, and simplified the origin comparison. Navigation and permission handlers now live directly beside window creation in `main-window.ts`; `window-security.ts` retains only the external-URL validator. Redirect handling remains outside that change.

## Recommendation: keep the policy small

This is a proposal derived from the evidence above, not a mandate to add a security framework.

| Boundary | Proposed Recount policy |
| --- | --- |
| Renderer | Retain explicit sandbox/context isolation/Node-disabled preferences. Keep normal `webSecurity` enabled. |
| Dev loading and navigation | Parse the configured dev URL once; require HTTP(S), then permit only exact parsed-origin equality for HTTP(S) navigation. No prefix, hostname-only, wildcard-port, or opaque-origin allowance. Treat local HTTP as a development-only exception to Electron's HTTPS guidance. Do not enable the exception in packaged production merely because an environment variable is present. |
| Production navigation | Deny renderer-initiated cross-document main-frame navigation, including same-file navigation. Trusted main-process initial loading remains separate. Keep SPA same-document routing. |
| Pop-ups | Always deny new Electron windows, including `about:blank`; optionally dispatch a validated external target through the shared opener. Do not adopt VS Code's auxiliary-window exception. |
| External URLs | Use one parsed-URL validator before every renderer-derived OS dispatch. Permit HTTP(S); retain `mailto:` only if Recount intentionally supports email links. Reject malformed URLs and every other scheme, including `file:`, `javascript:`, `data:`, and arbitrary app protocols. Treat this as risk reduction, not proof that every permitted destination or installed OS handler is safe. Catch/log opener failures without allowing navigation as fallback. |
| Permissions | Set request handler to `callback(false)` **and** check handler to `false` on each renderer session, before loading content. These are session-wide policies; future windows sharing a session share the denial. Add narrowly reviewed exceptions only for actual renderer features. |
| Dev redirects | If “same origin only” is meant to cover server redirects too, apply the origin rule to main-frame `will-redirect` and cancel off-origin redirects. Prefer cancellation without automatic OS dispatch for redirects; this avoids turning dev-server responses into external-launch triggers. |

The origin rule follows Electron's documented parsed-origin example; neither inspected application establishes that precise dev-server policy. HTTP(S)-only targets also prevent accidentally treating opaque origins such as the string `"null"` as trusted.

## Limits and follow-up boundaries

- `will-navigate` concerns main-frame user/page navigation, not programmatic `loadURL`/history methods, subframe navigation, or same-document hash/history changes. `will-frame-navigate` covers subframes, and server redirects have a separate cancellable `will-redirect` event. Thus a `will-navigate` handler is not an all-network-request firewall. [Navigation events](https://www.electronjs.org/docs/latest/api/web-contents#event-will-navigate), [frame navigation](https://www.electronjs.org/docs/latest/api/web-contents#event-will-frame-navigate), [redirects](https://www.electronjs.org/docs/latest/api/web-contents#event-will-redirect)
- A scheme allowlist does not establish user intent or prevent a compromised renderer from repeatedly launching permitted URLs. Confirmation/rate controls would be a separate product choice; they are not demonstrated by the simple Signal handler inspected here.
- Denying renderer session permissions is not a policy for native capture services or OS privacy grants. Confirm dev reloads and any actual clipboard/media features against the installed Electron version before implementation; this investigation did not run either application or exercise Recount.
- This is not a full preload/IPC, CSP, protocol, download, packaging/fuse, or dependency audit. Electron separately recommends IPC sender validation, CSP, and a custom protocol rather than `file://`; Recount currently uses `loadFile`, so navigation controls alone do not establish compliance with that broader checklist. [Items 7, 17, 18](https://www.electronjs.org/docs/latest/tutorial/security#checklist-security-recommendations)
- Electron documentation links are moving `latest` references; implementation links are pinned snapshots. Check API signatures against Recount's installed Electron version. No newer Screenpipe code, releases, or dependencies were researched or copied.
