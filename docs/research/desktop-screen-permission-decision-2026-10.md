# Desktop Screen Recording permission decision

Date: 2026-10-16. Question: should Recount retain a local Screenpipe permission patch, move it into its fork, or use the pinned collector unchanged?

This records research and the packaged follow-up comparison. The follow-up performed temporary local capture, without manually changing permission grants or resetting the permission database. Current behavior belongs in the desktop guide. The inspected fork revision is `96ef0e24147fc8895281f0ae3c549b480dbf605e`; this research does not authorize newer upstream Screenpipe code beyond the approved MIT ceiling `892199f742e46d0c5d9e8c06687b35ca7c2b6547`.

## Verified facts

- Electron exposes `systemPreferences.getMediaAccessStatus("screen")`. Its `askForMediaAccess` API accepts camera and microphone, not screen. Therefore a status check alone cannot request Screen Recording consent. [Electron systemPreferences](https://www.electronjs.org/docs/latest/api/system-preferences#systempreferencesgetmediaaccessstatusmediatype-windows-macos).
- Electron documents that desktop capture needs macOS consent and supports zero-sized thumbnails to avoid thumbnail processing. Recount checks status before collector startup. Explicit Enable/Retry actions can call `desktopCapturer.getSources` with zero-sized thumbnails when access is missing, then check status again. Background acquisition uses the check-only path. This is an Electron-mediated consent trigger, not an `askForMediaAccess("screen")` call. [Electron desktopCapturer](https://www.electronjs.org/docs/latest/api/desktop-capturer), [Recount consent gate](../../apps/desktop/src/recorder/screen-capture-access.ts).
- Apple's installed macOS 26 SDK `CGWindow.h`, lines 294–298, describes `CGPreflightScreenCaptureAccess` as checking the current process's existing access. The adjacent request declaration describes requesting access when absent, potentially prompting (its comment says “event listening”, apparently copied wording). Apple's web reference exposes the separate preflight/request APIs but no stronger guarantee about repeated prompts. An unconditional request call is therefore not evidence that an already-authorized process will prompt again. [Apple preflight API](<https://developer.apple.com/documentation/coregraphics/cgpreflightscreencaptureaccess()>), [Apple request API](<https://developer.apple.com/documentation/coregraphics/cgrequestscreencaptureaccess()>).
- The pinned fork calls `CGRequestScreenCaptureAccess()` whenever vision is enabled, ignores its return value, then polls the permission checker for up to 120 seconds. The checker uses preflight OR an image-capture probe. Its own comments identify context-dependent false positives/negatives; these comments are source claims, not independently validated OS guarantees. A guard using that checker is not a pure, authoritative preflight check. [Pinned engine](https://github.com/SemStassen/recount-screenpipe/blob/96ef0e24147fc8895281f0ae3c549b480dbf605e/crates/screenpipe-engine/src/bin/screenpipe-engine.rs#L754), [Pinned permission checker](https://github.com/SemStassen/recount-screenpipe/blob/96ef0e24147fc8895281f0ae3c549b480dbf605e/crates/screenpipe-core/src/permissions.rs#L131).
- Apple explains that some capture operations can return an app's own windows or desktop background without Screen Recording consent. Successful capture of something is not proof of permission to capture other applications. [Apple WWDC19: Advances in macOS Security](https://developer.apple.com/videos/play/wwdc2019/701/).
- Apple DTS says TCC requires a stable code signature to remember permission and warns that Apple Development and Developer ID identities differ to TCC. A development launch is insufficient evidence for packaged behavior. This guidance concerns TCC generally; it does not establish exactly which identity macOS attributes to Recount's detached recorder and child CLI. [Apple DTS guidance](https://developer.apple.com/forums/thread/663889).
- Apple's privacy guidance recommends requesting resources when clearly needed, preferably when someone uses the relevant feature, and avoiding requests at launch unless essential to application function. [Apple HIG: Privacy](https://developer.apple.com/design/human-interface-guidelines/privacy).

## Decision supported by the comparison

Use the unmodified approved collector. Recount owns capture intent, permission explanation, denial handling, and recovery. The local guard did not demonstrate a necessary product benefit on the tested macOS version; its application, hash, cache-key field, packaged patch files, and manifest field have been removed. The fork revision and upstream licensing ceiling are unchanged.

Moving the guard into the fork would have improved source ownership without demonstrating necessity or correcting its heuristic. If a distinct collector permission defect is reproduced later, make a narrow, reviewed fix in the fork and pin its immutable revision. Do not introduce a permission-skip interface without such evidence.

The implementation now separates consent requests from background checks:

| Situation | Recount behavior |
| --- | --- |
| Capture disabled | No collector acquisition or consent request. |
| Explicit Enable or Retry that starts an attempt | May request consent, then requires granted access before launching the collector. Existing enable-versus-retry semantics remain. |
| Background startup, wake, unlock, automatic recovery | Checks existing permission. Missing access fails the attempt without initiating Recount's consent request or automatic permission retry. |
| Permission denied | Capture intent remains saved; capture stays unavailable until explicit recovery or a later eligible reconciliation. |

Only the explicit paths pass `"request"` through the recorder-owned acquisition contract; background paths default to `"check"`. Tests exercise that selection, including recovery and startup ordering, and the native gate's check/request behavior. Apple recommends contextual permission requests when a feature is used and avoiding unnecessary launch-time requests. These are Recount's initiation rules, not a promise to suppress OS-mandated reminders. [Apple privacy guidance](https://developer.apple.com/design/human-interface-guidelines/privacy), [recorder](../../apps/desktop/src/recorder/recorder.ts), [native gate](../../apps/desktop/src/recorder/screen-capture-access.ts).

## Packaged comparison, 2026-10-16

Host: macOS 26.5.2 (25F84), Apple Silicon. Unpatched source was archived from exact fork revision `96ef0e24147fc8895281f0ae3c549b480dbf605e`, built with Rust 1.93.1, `--offline --locked --release --jobs 1`, and no source patch. The engine source blob matched the pinned Git blob `172e51fe1e29186c41abd61cd7b733d7828bccfa`. The patched baseline came from the installed package, whose manifest attested to the same snapshot and patch SHA256 `9ec83c70858d8f09bd5b49e74f02150e5cd0356321a961ba38bd3037a9a7b608`.

A freshly rebuilt ad-hoc package reached failed, while an unchanged copy of the installed package reached ready. This introduced a signing/consent confound; the failed state alone does not identify the collector as its cause. The controlled comparison used one unchanged signed package, designated code hash `4ca0d49d8afcc37683facc5ef5e0b56ea2f1adda`, with isolated application/recorder profiles and capture data. It exercised the real application-to-independent-recorder launch and changed only the native executable at one fixed `SCREENPIPE_EXECUTABLE` override path. Process inspection verified that both trials launched that path. The installed app and its data were not replaced.

| Observation | Patched | Unpatched |
| --- | --- | --- |
| Enable result | Ready; history available | Ready; history available |
| Aggregate capture | 11 frames in patched trial data | Initial startup frames, followed by 37 frames attributed to a non-Recount application |
| Consent interaction required during starts | None | None |
| Dashboard termination | Recorder remained reachable while disabled | Active capture stayed ready; collector also restarted with dashboard absent |
| Disable | Stopped; history unavailable while disabled | Stopped; native child exit verified |

The unpatched external-app check matters: its first two frames were attributed to Recount itself, which would not establish cross-application access. The follow-up exposed an existing Chrome window and checked a boolean derived from summary app names, without printing captured text or names into the report. A further isolated run tested nine saved JPEG images with local Apple Vision OCR for a public Electron documentation page; none matched the expected page text. This did not establish cross-application pixel access. App attribution alone cannot fill that gap. Trial durations and screen activity differed; these counts establish saved frames, not equivalent image content, performance equivalence, or savings.

Both collector variants use authenticated local RPC through the real recorder. Summaries were obtained through its bounded history operation. Temporary capture was disabled after the trials. Recount's subsequent build uses the tested unmodified native artifact and the new consent selection; the controlled native A/B used the unchanged installed JavaScript to keep its permission identity constant.

The final updated package passed deep, strict signature verification and patch-free manifest/license checks. A separate windowless background launch with saved `captureEnabled: true` reported `failed` / `captureUnavailable`; its log classified the cause as `permissionDenied`, and process inspection found no native collector child. This exercised the new package's denied-access startup without initiating a Recount consent request. It is distinct from the granted native A/B, which kept the original signed JavaScript unchanged.

All isolated recorder processes were stopped and their temporary capture datasets removed. The installed recorder subsequently reported enabled, ready, and history available. The original installed bundle and its data were not replaced.

### Positive pixel verification follow-up

A subsequent isolated run of the unchanged installed package launched the unpatched executable at the fixed override path. Process inspection identified recorder PID 87536 and its native child PID 87548. All 31 file-backed Mach-O sections of that executable matched the unpatched Cargo build; its signed-file SHA256 was `a72c5b7bd8af8257519a85bab002cfcbcafbed5cf692ead5a4f49360bd129d0a`. This comparison excludes signature/layout differences while checking the actual executable sections.

Direct inspection of saved Screenpipe JPEG `1792146770708_m1.jpg` showed the separate **Zed** application: its menu bar, source editor, Recount repository file tree, and terminal. Independent Apple Vision OCR on that JPEG recognized `Zed` and the visible source identifier `getSelfWorkspaceMemberQuery`. This establishes other-application pixel capture, independently of Screenpipe app attribution, accessibility text, or its own OCR database. The saved JPEG SHA256 is `5043e6690c0aa0548c523c6a30deffdf271f32a8ba8d10788c7d8e6101b922e6`; one evidence copy is retained locally at `/private/tmp/recount-screenpipe-comparison/verified-zed-pixels.jpg`.

The intended TextEdit marker was visible through the UI automation surface but absent from the captured display; inspecting the actual JPEG resolved that mismatch. An initial OCR assertion also expected a source identifier that was not present. The positive assertion uses the identifier actually visible in the saved pixels. Neither failed marker assertion is treated as evidence of capture failure or success.

Capture was disabled, native child exit verified, and only the isolated recorder stopped. Its dataset and temporary marker were removed; the single evidence JPEG and aggregate results remain outside the repository. No grant was accepted, reset, or changed.

Verification also passed the desktop suite (85 tests, one opt-in smoke test skipped), application and recorder builds, macOS packaging, desktop checks, documentation links, and the final repository `vp check`. Concurrent unrelated working-tree edits were present; these results do not imply a full `vp run ready` on every subsequent edit.

## Verification limits

This establishes successful collector startup and cross-application pixel capture under the existing authorization state on this host and signing configuration. It does not qualify fresh grants, denial/revocation transitions in macOS itself, periodic reminders, Developer ID distribution signatures, login launch, or every supported OS version. Those require an isolated account/device and stable distribution identity. No OS permission acceptance or reset was performed on the live user's grant.

The application gate prevents collector launch when its access check fails, so the unpatched collector's own prompt is not used to obtain missing app consent. The native comparison and separate acquisition-policy tests establish different guarantees; neither should be presented as a complete OS permission matrix.
