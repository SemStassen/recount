# Toast authoring APIs: Sonner, react-hot-toast, Chakra/Ark, and Base UI

**Date:** October 6, 2026. **Status:** Research and proposal, not accepted policy. No application code changed.

**Question:** What do established libraries actually type, and what is the smallest readable Base UI hook that requires a title and `success | error` on `add`, supports loading/promise states, and preserves titles during partial updates?

## Recommendation

Keep Base UI's object-shaped `add({ title, type, ... })`. Use **one strict creation interface, two derived aliases, and only the promise-result generic**. Do not mirror Base UI's custom-data generics across four interfaces and every hook method without a consumer that needs them. Keep native Provider, toast objects, timers, and promise implementation.

Sonner/react-hot-toast's named methods are useful precedent for `loading(...)`, but switching to `success(...)`/`error(...)` is not necessary to meet the explicit `add` contract. Chakra/Ark demonstrates that object creation with a type discriminator is also an established pattern. None of these libraries directly supplies Recount's required, non-null title contract. [S1][S2][H1][H2][C1][Z1]

## What the libraries actually do

| Library | Authoring input and variants | Title/message strictness | Updates |
| --- | --- | --- | --- |
| **Sonner** | `toast(message, options?)`, `toast.success(message, options?)`, `toast.error(...)`, `toast.loading(...)`. `ExternalToast` is derived with `Omit<ToastT, ...>` and excludes public `type`/`title`; named methods supply the type. | A message argument is required, but its type includes `ReactNode`, hence null/undefined. Stored `title` is optional. This is not a non-null-title guarantee. | Reuse `id` in another toast call; no dedicated public `update` on the inspected exported facade. Existing records merge, but `create` explicitly writes `title: message`, so this is not a description-only patch API preserving an omitted message. [S1][S2][S3] |
| **react-hot-toast** | One `ToastHandler = (message: Message, options?: ToastOptions) => string`; `success`, `error`, `loading`, and `custom` reuse it. `ToastOptions = Partial<Pick<Toast, ...>>` excludes message/type. | Required message argument, but `Renderable` includes `null` and callbacks can return null. No separate title field. | Reuse `id` in another handler call. Each call constructs a toast including message/type/default fields, then upserts it; not a sparse arbitrary-fields update API. [H1][H2][H3] |
| **Chakra UI / Ark UI / Zag** | Chakra re-exports Ark's `createToaster`; Ark defaults its store content generic to `ReactNode`. `create({ title, description, type, ... })` coexists with named `success`, `error`, `loading`, etc. | Zag `Options<T>` has optional `title`, description, and type. `Type` allows known variants **and arbitrary strings**. Ark's generic controls title/description content, not custom toast metadata. | Public store signature is `update(id, Partial<ToastProps<V>>)`. Inspected implementation delegates to `create({ id, ...data })`, shallow-merging an existing record. Omitted title survives, but explicit undefined can overwrite it; exported option types explicitly include undefined. [C1][C2][A1][Z1][Z2] |
| **Base UI 1.8.0** | `add(options)` and `update(id, optionsOrCallback)`. `Data` describes custom `data`, not title/type. Native title/type are optional; type is a string. | No required-title or success/error-only creation contract. | Sparse update object or callback; shallow-merges updates into the current toast. Omitted title survives. Its native `ReactNode` title also permits explicit undefined, so the wrapper must narrow that field. [B1][B2][B3] |

### Promise typing: the useful generic is the resolved value

- **Sonner:** `promise<ToastData>(Promise<ToastData> | (() => Promise<ToastData>), data?)`. Loading/success/error configuration fields are optional. Success supports message values/callbacks and extended `{ message, ...options }` results, including asynchronous callbacks. Success callbacks receive `ToastData`; error result aliases use their default `any`. An extended result requires a `message` property, but `ReactNode` still allows nullish content. Return supports `unwrap(): Promise<ToastData>` (optionally attached to the ID); it is not Base UI's `Promise<Value>` API. [S1][S2][S3]
- **react-hot-toast:** `promise<T>` requires loading, allows optional success/error, and uses `ValueOrFunction<Renderable, T>` for success and `ValueOrFunction<Renderable, any>` for error. Per-state options live in a separate `DefaultToastOptions` argument. It returns the original/resulting `Promise<T>`. Its reusable `ValueOrFunction` alias is reasonable because the library uses it throughout messages and rendering—not evidence that Recount needs another generic helper. [H1][H2][H3]
- **Zag/Ark:** `PromiseOptions<V, O>` reuses `Omit<Options<O>, "type">` for state objects. `V` is the promise result; `O` is title/description content. Loading is required, success/error optional. Success gets `V`; error gets **unknown**. Success may override type to `success | warning`. Store promise returns `{ id, unwrap } | undefined`. This is strong precedent for deriving state shapes and treating rejection values as unknown. [A1][Z1][Z2]
- **Base UI:** `promise<Value, Data>` requires all three states, accepts strings or update-option objects, and success/error callbacks return either. Strings become **descriptions**, not titles. Base UI assigns loading/success/error itself and returns `Promise<Value>` preserving result/rejection. For Recount, keep that behavior but require titled objects and `unknown` in the caller-facing error callback. [B1][B2][B3][B4]

The libraries do not share one universal toast API. Borrow their **derived option shapes** and **resolved-value inference**, not their permissive authoring contracts or different promise returns.

## Proposed hook

The following is a standalone proposal for replacing only the types/hook portion of [`toast.tsx`](../../packages/ui/src/components/toast.tsx), not its composition/rendering. Three named shapes; no generic creation/update/state interfaces, no copied manager return interface, no separate generic promise-options interface:

```ts
import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import type { ToastManagerAddOptions, ToastObject } from "@base-ui/react/toast";
import type { ReactNode } from "react";

export interface ToastOptions extends Omit<
  ToastManagerAddOptions<object>,
  "transitionStatus"
> {
  title: NonNullable<ReactNode>;
  type: "success" | "error";
}

export type ToastUpdates = Partial<Omit<ToastOptions, "id">>;
type ToastMessage = Omit<ToastOptions, "id" | "type"> & { type?: never };

export function useToastManager() {
  const manager = ToastPrimitive.useToastManager<object>();

  return {
    toasts: manager.toasts,
    close: manager.close,
    add(options: ToastOptions) {
      return manager.add(options);
    },
    loading(options: ToastMessage) {
      return manager.add({ ...options, type: "loading" });
    },
    update(
      id: string,
      options: ToastUpdates | ((toast: ToastObject<object>) => ToastUpdates)
    ) {
      return manager.update(id, options);
    },
    promise<Value>(
      value: Promise<Value>,
      options: {
        loading: ToastMessage;
        success: ToastMessage | ((value: Value) => ToastMessage);
        error: ToastMessage | ((error: unknown) => ToastMessage);
      }
    ) {
      return manager.promise(value, options);
    },
  };
}
```

### Why these details matter

1. **Creation is strict at the hook, not merely in an exported alias.** `add`'s actual parameter requires both title and success/error. Explicitly returning the overridden commands avoids leaving a native broad overload in an intersection or exposing an unrestricted method accidentally. Base UI remains the implementation. [B2]
2. **Updates derive from the narrowed creation shape.** `Partial` makes title/type optional without broadening them back to native `ReactNode`/string. `id` belongs to the separate argument. Native add options unusually include `transitionStatus`, whereas native update options exclude it; omit this lifecycle field once from creation so both derived shapes stay authoring-only. [B2]
3. **Partial does not mean erase.** Recount enables `exactOptionalPropertyTypes` in [`base.tsconfig.json`](../../packages/config/src/base.tsconfig.json). Therefore `title?: NonNullable<ReactNode>` permits omission but rejects explicit `title: undefined` and `title: null`, including updater callback results. Native shallow merge preserves omitted fields. This guarantee applies to typed callers under that setting, not untyped JS, casts, or direct native-manager access. If this becomes a library for consumers without that flag, add an explicit title-preserving normalization step rather than claiming `Partial` alone enforces it. [B3][T1]
4. **Promise states reuse required title, without caller-selected type.** `ToastMessage` derives the titled options and `type?: never` rejects a supplied variant even on predeclared objects; Base UI owns transitions. No string shorthand because Base UI would turn it into description-only content. The same shape serves `loading`. [B3][B4]
5. **Native loading already persists.** Base UI avoids timers while type is loading. The helper need not force `timeout: 0`: keeping the timeout absent lets an eventual success/error update use the Provider default. The current helper writes zero, which persists after a manual type change unless settlement supplies a timeout. The current work-suggestions caller does supply settlement timeouts, so this is a simpler default, not a claim that that caller is broken. Explicit `timeout: 0` remains available when intended. Promise settlement already restores the state's timeout/default natively. [B3]
6. **Return native objects honestly.** `toasts` and callback arguments remain `ToastObject<object>` with optional titles and a broad type. They can contain loading toasts and toasts created through native entry points. Do not pretend they are all `ToastOptions`. `NonNullable<ReactNode>` requires non-nullish content, not visible/nonempty content: false/empty strings are still valid. [B2]
7. **No promise reimplementation or async wrapper.** Return `manager.promise(...)` directly. Its inferred `Promise<Value>` keeps success callback inference and preserves rejection. Rejections can be any JS value, so `unknown`, not `Error`, is the safe input; callers narrow it. [B3][T2]

Example:

```ts
const toast = useToastManager();
toast.add({ title: "Saved", type: "success" });

const id = toast.loading({ title: "Generating suggestions…" });
toast.update(id, { description: "Reading recorded activity…" }); // keeps title
toast.update(id, { title: "Suggestions ready", type: "success" });

await toast.promise(save(), {
  loading: { title: "Saving…" },
  success: (result) => ({ title: `Saved ${result.name}` }),
  error: (error) => ({
    title: "Save failed",
    description: error instanceof Error ? error.message : "Try again.",
  }),
});
```

## Which original generics are unnecessary?

The inspected wrapper has `Data` on four interfaces and the hook, plus `T extends Data = Data` on add/loading/update/promise. These only preserve the native `data` escape hatch; **none is needed to require a title or constrain type**. The inspected work-suggestions consumer uses title, description, type, priority, timeout, and IDs—no custom data. A repository search found no other wrapper consumers outside its own renderer. Fixing native `Data` to `object` retains the ability to attach an object without advertising a typed custom-data API. [B2]; local evidence: [`work-suggestions-controls.tsx`](../../packages/interface/src/features/time-tracking/work-suggestions/work-suggestions-controls.tsx).

In particular, a caller-selected update `T` is not evidence that a given string ID actually belongs to a toast carrying that shape. Repeating the native generic does not give ID/data correlation. If a future renderer genuinely needs custom data, introduce one concrete application data type, or one hook-level generic then; do not preserve per-call polymorphism speculatively.

**Keep `Value` on promise.** It connects the supplied promise, success callback, and return value. There is no analogous rejection generic in JavaScript's `Promise<T>`. [B2][T2]

This deliberately supersedes the generic-heavy recommendation in [`base-ui-toast-patterns-2026-10.md`](base-ui-toast-patterns-2026-10.md) for the present hook-only, no-custom-data requirement; that note's native runtime/Provider findings remain useful. No external manager factory, custom Provider adapter, named success/error aliases, or runtime validation layer is proposed.

## Verification and limits

An isolated strict TypeScript check against installed Base UI 1.8.0 declarations passed with `exactOptionalPropertyTypes`. It checked promise result/success inference, unknown rejection input, object/callback updates, and rejection of missing title/type, ordinary loading, null/undefined titles, title-erasing callback updates, caller-selected loading type, string promise states, and title-less success states. The temporary check lives outside the repo; no application code/tests/config were changed. This is type verification and source inspection, not browser execution. Full repository checks were not run for this research-only addition.

Sources are official docs and first-party source; GitHub links below pin the inspected main revisions where available. This compares those source snapshots, not a claim that every released version has identical signatures. Base UI findings target the installed/released 1.8.0. Optional shadcn patterns were not needed to resolve the API question.

## Primary sources

- [S1] [Sonner types: `ExternalToast`, `PromiseData`, `ToastT`](https://github.com/emilkowalski/sonner/blob/8e4662b39255120b62138312058f5d77c0139a5e/src/types.ts)
- [S2] [Sonner public methods, merge behavior, promise implementation](https://github.com/emilkowalski/sonner/blob/8e4662b39255120b62138312058f5d77c0139a5e/src/state.ts)
- [S3] [Sonner official toast API](https://sonner.emilkowal.ski/toast)
- [H1] [react-hot-toast types: `Renderable`, `ToastOptions`, `ValueOrFunction`](https://github.com/timolins/react-hot-toast/blob/e725d38e0faec05f7b8fb10644b616ef978d2f4d/src/core/types.ts)
- [H2] [react-hot-toast handlers and promise implementation](https://github.com/timolins/react-hot-toast/blob/e725d38e0faec05f7b8fb10644b616ef978d2f4d/src/core/toast.ts)
- [H3] [react-hot-toast official API: promises and updating by ID](https://react-hot-toast.com/docs/toast)
- [C1] [Chakra official toast docs](https://chakra-ui.com/docs/components/toast)
- [C2] [Chakra toast implementation and Ark re-exports](https://github.com/chakra-ui/chakra-ui/blob/f799e4d478d31fdae1311fad6c6de7cca47b9d3e/packages/react/src/components/toast/toast.tsx)
- [A1] [Ark React `createToaster` and its content generic](https://github.com/chakra-ui/ark/blob/54e8c1170b7eaac18897817e45014722bd87adcf/packages/react/src/components/toast/create-toaster.tsx)
- [Z1] [Zag toast option, store, update, and promise types](https://github.com/chakra-ui/zag/blob/0e23ed728c3f2fbdd1ee43dc09f0e5e6df9cb4ff/packages/machines/toast/src/toast.types.ts)
- [Z2] [Zag toast store implementation](https://github.com/chakra-ui/zag/blob/0e23ed728c3f2fbdd1ee43dc09f0e5e6df9cb4ff/packages/machines/toast/src/toast.store.ts)
- [B1] [Base UI official toast docs](https://base-ui.com/react/components/toast)
- [B2] [Base UI v1.8.0 hook and exported types](https://github.com/mui/base-ui/blob/v1.8.0/packages/react/src/toast/useToastManager.ts)
- [B3] [Base UI v1.8.0 store: shallow updates, loading timers, promise transitions](https://github.com/mui/base-ui/blob/v1.8.0/packages/react/src/toast/store.ts)
- [B4] [Base UI v1.8.0 promise option resolver](https://github.com/mui/base-ui/blob/v1.8.0/packages/react/src/toast/utils/resolvePromiseOptions.ts)
- [T1] [TypeScript `exactOptionalPropertyTypes`](https://www.typescriptlang.org/tsconfig/exactOptionalPropertyTypes.html)
- [T2] [TypeScript's standard `Promise<T>` declaration](https://github.com/microsoft/TypeScript/blob/v5.9.3/src/lib/es5.d.ts)
