# Desktop tracker authentication and account ownership

Investigated 2026-09-17 using first-party documentation. This revisits the authentication questions left open in [EARLY and Rize capture lifecycle](early-rize-capture-lifecycle.md). No account experiments were performed. “Unknown” means the reviewed sources do not establish the behavior, not that the product lacks it. Product behavior does not establish credential format, token lifetime, or process architecture.

## Findings

The evidence supports more than one viable model. Memtime explicitly permits capture before login and after logout, tying it to the computer user. Timely and RescueTime expose a desktop account connection. Timing and ManicTime explicitly separate local operation from cloud/server connectivity. EARLY separates local automatic context from time entries. The sources below establish these product behaviors; they do not select Recount's policy or credential implementation.

Crucially, a tracker having its own sign-out control does **not** prove that browser logout leaves it running. Offline continuation does **not** prove offline startup, indefinite authorization, or behavior after confirmed revocation.

## Evidence matrix

| Product | Documented account and capture behavior | Connectivity, ownership, and limits |
| --- | --- | --- |
| **Memtime** | Capture can begin before login and continues after logout while the app runs, subject to required device permissions. Collection is associated with the computer user rather than the Memtime session. | Raw activity remains local; time entries can be sent to connected third-party tools. This directly documents collection independent of application login, but does not establish cross-account history visibility or migration rules. [When Memtime tracks activities](https://knowledgebase.memtime.com/en/how-does-memtime-track-and) |
| **Timely Memory (Windows)** | “Connect account” opens the browser; an existing browser login can connect Memory automatically. Memory displays its own account email and Log out control, alongside separate tracking on/off and pause controls. | Troubleshooting asks users to check that Memory and Timely use matching emails. Removing Memory in web Ecosystem settings logs it out and deletes existing unlogged memories; this is stronger than ordinary dashboard logout. Offline collection, expiry, remote-disconnect latency, and buffered-data handling on account switch remain unknown. [Memory for Windows](https://hub.timely.com/migration/help-center/customizing-memory-1) |
| **RescueTime** | Desktop Settings → Sign Out or tray/menu → Log Out signs the desktop app out completely. Switching account then requires website sign-in and “Activate Assistant” to reconnect. [Account switching](https://help.rescuetime.com/article/291-resetting-configuration-in-the-assistant) | Local collection uploads periodically; short disconnected periods do not create gaps. Multiple computers signed into one account aggregate their activity. No reviewed guarantee covers offline restart, maximum disconnected duration, expiry, or reassignment of unsent data. [How RescueTime works](https://help.rescuetime.com/article/245-how-rescuetime-works) |
| **Rize** | Setup asks users to install, create/sign into an account, grant OS permissions, then tracking begins. [Getting started](https://rize.io/guides/getting-started) Pause is an explicit control, separate from account setup. [Tracking guide](https://rize.io/guides/how-tracking-works) | Rize's own product-selection page says desktop capture works offline and syncs on reconnect; this is a product claim without detailed failure semantics. [Offline support](https://www.rize.io/how-to-choose-time-tracking-software) Browser logout, desktop sign-out effects, expiry, and account-switch history behavior remain unknown. |
| **EARLY / Timeular** | Desktop and web expose Sign out, returning to the sign-in screen. This does not document the automatic collector's resulting state. [Password reset](https://support.early.app/en/articles/7060782-how-to-reset-your-password) | Automatic app/site context is encrypted and stored only locally; creating a time entry from that context is a separate action. [Automatic Tracking](https://support.early.app/en/articles/7257317-automatic-tracking) Desktop time entries can be created offline and sync later; this article does not specifically guarantee automatic-context capture after an offline restart. [Offline tracking](https://support.early.app/en/articles/4120155-offline-tracking) |
| **Timing** | Local tracking data stays on the device unless optional cloud sync is enabled. [Local data and optional sync](https://timingapp.com/terminal?lang=en) An account enables cloud features; signing into sync merges existing local history with the account's history. [Sync](https://timingapp.com/help/sync) | Web access has a browser login. [Web app](https://timingapp.com/help/web) Local collection and cloud identity are separable, but exact collection behavior after logout/expiry and user-switch isolation are not established. Enabling 2FA does not terminate already-active sessions, which illustrates that a security-setting change need not equal revocation. [Sync FAQ](https://timingapp.com/help/sync) |
| **ManicTime** | Windows offers explicit server connection credentials, selection of data to send, a displayed sending User, and controls to edit/delete the connection or pause sending. [Server connection](https://docs.manictime.com/win-client/connecting-with-manictime-server) | On-premises documentation says clients remain fully functional while the server is unavailable and upload on reconnect. This is not a blanket guarantee about every cloud-auth failure. [Server FAQ](https://docs.manictime.com/server/on-premise-installation/faq/quick-installation) Linux can track locally without a connection, although viewing requires connecting later. [Linux setup](https://docs.manictime.com/linux/installation) Windows explicitly separates tracker and UI processes. [General settings](https://docs.manictime.com/win-client/settings/general) |
| **ActivityWatch** | Starting the desktop bundle starts the server and watchers, with a localhost dashboard. [Getting started](https://docs.activitywatch.net/en/latest/getting-started.html) | Optional synchronization uses files through an external syncing tool. [Syncing](https://docs.activitywatch.net/en/latest/syncing.html) This is a local architecture comparator, not evidence for a SaaS account-expiry policy. |

## What this means for Recount

One useful revocation distinction is explicit in ManicTime: archiving a User blocks sending data to the server and logging in (with an administrator exception), while historical data remains in reports. The documentation does not say that local collection stops. [Users and teams](https://docs.manictime.com/server/administration/users-and-teams)

At the time of investigation, the implementation gave the tracker autonomous validation but linked its authority to the dashboard's Better Auth session. The subsequent decision in [ADR-0007](../adr/0007-separate-capture-intent-from-history-availability.md) removes this bridge in favor of local capture. The former implementation worked as follows:

- [Interface main](../../packages/interface/src/main.tsx) observes the auth session and requests synchronization.
- [Desktop IPC](../../apps/desktop/src/app/screen-observation/ipc.ts) obtains the HTTP-only session cookie in the main process for authorized synchronization.
- The [tracker coordinator](../../apps/desktop/src/tracker/coordinator.ts) begins signed out and verifies on startup. During ongoing operation, network failure can retain previously verified eligibility only until expiry.
- Credential persistence encrypted the credential, while verification called the backend session endpoint. This module has since been removed.

These are separate concerns from having a background process. Moving synchronization out of React could improve ownership without changing the session policy. Conversely, removing the React observer alone would not define startup authorization, logout, revocation, or history ownership.

The investigation suggests evaluating four responsibilities separately before choosing an implementation:

1. **Capture permission:** has this device's user enabled collection, and are OS permissions satisfied?
2. **History ownership:** which User, local profile, or device owns each observation?
3. **Server authorization:** may the device upload or query account data now?
4. **Dashboard session:** may the current UI access server-backed features now?

This is a proposed decision framework, not a new domain model or ADR decision. Competitor evidence supports exploring both an explicitly connected tracker and local capture with separately authorized synchronization. Memtime makes the latter a documented product precedent, rather than an inference from offline support. It does not select between them for Recount.

[ADR-0007](../adr/0007-separate-capture-intent-from-history-availability.md) at the time required authentication for capture and history access, stops collection on full sign-out or confirmed expiry, and requires verification on a fresh tracker launch. Those are product-policy choices worth revisiting independently of the decision to run a background tracker. A local model could remove authentication from capture eligibility, but would still need explicit decisions about history access, account switching, and any later transfer into account-owned records.

## Questions to settle before revising the ADR

| Scenario | Decision or evidence needed |
| --- | --- |
| Dashboard closes, session lookup fails, or browser logs out | Which are merely UI events, and which intentionally disconnect this device? |
| Desktop user selects Sign out | Stop capture, disable upload, lock history, erase credentials, or some explicit combination? What wording communicates it? |
| Connectivity disappears during capture | Continue for how long, with what visible state? Treat inability to verify separately from confirmed rejection. |
| App starts or device reboots offline | May persisted ownership/authorization suffice, even without a fresh server response? This differs from continuing an already-verified process. |
| Credential expires or server revokes access | Stop local collection, stop server synchronization, or both? What is the maximum delay before a connected device reacts? |
| Another User signs in under the same OS account | How are old history and unsent observations isolated? Is importing prior local data a deliberate action? |
| User pauses capture or disconnects an account | Does yesterday's history remain readable, and by whom? Which preference survives reconnection? |

Before relying on competitor parity, the useful experiment would compare those scenarios on representative apps with test accounts, including offline restart and buffered-data account switching. Public documentation leaves those details unresolved. For Recount, choose the intended outcomes first; only then compare the complexity of session-based authorization, a dedicated device connection, and local-first capture. These findings preceded the local-only decision now recorded in ADR-0007.
