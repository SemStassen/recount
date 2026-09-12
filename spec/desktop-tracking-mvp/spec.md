# Establish an independently running desktop tracking MVP

Draft: test-boundary confirmation and issue-tracker publication pending.

## Problem Statement

Recount needs a usable Screen Capture MVP with the correct ownership boundaries. Currently, Electron owns capture, process availability represents capture intent, and capture authorization is disconnected from sign-in. This prevents reliable background tracking and would require significant restructuring as the desktop product grows.

## Solution

Run an independent background tracker alongside the Electron dashboard, within the same desktop application project. The tracker owns Screen Capture and Recorded Activity access. The dashboard connects to it and can exit without stopping capture.

Persist the local OS user's Capture Preference separately from authorization and runtime status. Prioritize a working development workflow; defer production OS integration.

## User Stories

1. As a User, I want to enable Screen Capture explicitly, so that tracking reflects my intent.
2. As a User, I want to pause capture, so that new activity stops being collected.
3. As a User, I want my Capture Preference remembered across launches, so that I do not repeatedly configure tracking.
4. As a User, I want my preference independent of the selected Workspace, so that switching Workspaces does not change tracking.
5. As a User, I want tracking to continue after closing the dashboard, so that collection does not require an open window.
6. As a User, I want tracking to continue after quitting or crashing the dashboard, so that reporting and collection have independent lifetimes.
7. As a User, I want reopening the dashboard to reconnect to the existing tracker, so that it does not create duplicate collectors.
8. As a User, I want capture to require sign-in, so that collection respects authorization.
9. As a User, I want Recorded Activity access to require sign-in, so that dashboard access respects authorization.
10. As a User, I want signing out to stop capture and outstanding queries, so that authorization is revoked immediately.
11. As a User, I want confirmed authentication expiry to stop capture, so that invalid Sessions cannot continue collecting.
12. As a User, I want temporary network failures distinguished from sign-out, so that connectivity alone does not revoke an established Session.
13. As a User, I want signing back in to restore capture according to my preference, so that sign-out does not erase my settings.
14. As a User, I want collector failures distinguished from intentional pause, so that status explains what happened.
15. As a User, I want to retry a failed collector manually, so that I can recover during MVP testing.
16. As a User, I want to review activity collected during an authorized Session, so that I can verify tracking works.
17. As a User, I want any temporary history limitation while paused stated clearly, so that I understand the MVP's behavior.
18. As a developer, I want to launch the tracker independently, so that I can test collection without Electron.
19. As a developer, I want an explicit complete-stop operation, so that I can terminate owned processes without changing stored preferences.

## Implementation Decisions

- Keep dashboard and tracker within the desktop application project, with separate entry points and build outputs.
- Run the tracker independently of Electron. Bun or Node is an initial runtime option; the specific runtime remains an implementation choice.
- Move ownership of the observation controller, Screenpipe session/client, authorization, and preference storage into the tracker.
- Preserve the shared browser-safe host capability. The desktop adapter communicates with the tracker through authenticated local IPC.
- Distinguish IPC client authentication from the signed-in User's capture authorization.
- Persist Capture Preference for the local OS user on this device, independently of Workspace selection.
- Represent preference, authorization, collector lifecycle, and history availability separately. Failure and shutdown must not overwrite preference.
- Establish authorization on tracker startup without requiring the dashboard to open. Connect subsequent sign-in, sign-out, and confirmed invalidation to tracker eligibility.
- Prevent multiple tracker instances from starting duplicate collectors.
- Preserve owned-process cleanup and cancellation of outstanding queries on sign-out or complete shutdown.
- Expose collector failure and manual retry. Do not equate a responding HTTP server with confirmed capture readiness.
- Keep history queries separate from capture controls in the contract. For this MVP, history may remain unavailable while paused; expose that limitation explicitly.
- Retain the approved Screenpipe revision, 892199f742e46d0c5d9e8c06687b35ca7c2b6547, and existing executable approach.

## Testing Decisions

Proposed test boundaries await user confirmation.

- Use the tracker's public capability/IPC boundary as the primary behavioral test seam.
- Reuse existing controller and session test infrastructure to control authentication, collector failures, and process exits.
- Assert externally observable behavior: preference persistence, authorization enforcement, cancellation, status, retry, and history availability.
- Add process integration coverage proving dashboard shutdown does not stop tracking and duplicate dashboard launches do not create another collector.
- Keep existing adapter and payload-validation tests where applicable; avoid assertions about internal scopes or class structure.
- Run a real Screenpipe smoke test confirming authorized capture produces Recorded Activity and pause stops new capture.
- Update tests that currently encode Electron-owned capture lifetime or conflate process state with Capture Preference.

## Out of Scope

- Native menu-bar/system-tray controls.
- OS login registration and automatic tracker supervision.
- Automatic collector recovery.
- Coordinated updates, version migration, and uninstall integration.
- Full sleep/unlock handling.
- Complete history availability while paused.
- Full ADR-0007 compliance or production distribution readiness.

## Further Notes

ADR-0007 remains the target architecture. These deferrals are explicit MVP limitations, not changes to that decision. Existing browser-safe capabilities and process cleanup should be reused.

Publish to the configured project issue tracker with the ready-for-agent triage label after the test-boundary check. This draft is not yet a published issue.
