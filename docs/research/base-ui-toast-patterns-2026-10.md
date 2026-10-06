# Base UI Toast: native patterns and minimal narrowing

**Date:** October 6, 2026. **Question:** How should Recount require a title and `success | error` for ordinary toast creation while preserving Base UI's promise, update, and Provider behavior?

**Status:** Research and implementation proposal, not accepted policy. Inspected the official docs and installed `@base-ui/react` **1.8.0** declarations/ES modules under `packages/ui/node_modules/@base-ui/react/toast`. No application code changed.

## Native behavior

- **Use the hook inside a Provider.** `Toast.useToastManager<Data>()` supplies reactive `toasts` plus `add`, `update`, `close`, and `promise`. The hook gets its store from context; it does not accept a manager argument. Render `toasts.map(toast => <Toast.Root toast={toast} … />)` inside that Provider. [Docs: hook](https://base-ui.com/react/components/toast#usetoastmanager), [v1.8.0 hook source](https://github.com/mui/base-ui/blob/v1.8.0/packages/react/src/toast/useToastManager.ts).
- **An external manager is optional.** Create one stable `Toast.createToastManager<Data>()` instance and pass that actual instance to `<Toast.Provider toastManager={manager}>`. External callers and the context hook then feed the same Provider-owned store. The external instance has no reactive `toasts` array. There is no need to create a manager merely to use the hook. [Docs: global manager](https://base-ui.com/react/components/toast#global-manager).
- **The external manager is an event emitter, not a retained queue.** Installed `createToastManager.mjs:5–18` stores listeners only; Provider subscribes in a React effect (`provider/ToastProvider.mjs:34–54`). Calls before subscription are not buffered. Keep the instance stable and call it after the Provider is mounted/subscribed. The Provider uses the existing `' subscribe'` member; application code should not recreate that protocol. [v1.8.0 manager source](https://github.com/mui/base-ui/blob/v1.8.0/packages/react/src/toast/createToastManager.ts), [Provider source](https://github.com/mui/base-ui/blob/v1.8.0/packages/react/src/toast/provider/ToastProvider.tsx).
- **Updates accept objects or callbacks.** `update(id, prevToast => ({ … }))` receives the current native `ToastObject<T>`; `prevToast.data` can be absent. Updates shallow-merge into the toast, replacing `data` as a whole. The installed store skips callbacks for missing/closing toasts. Preserve this callback overload rather than reducing `update` to object-only. [Docs: update](https://base-ui.com/react/components/toast#update-method), installed `store.mjs:152–186` ([upstream store](https://github.com/mui/base-ui/blob/v1.8.0/packages/react/src/toast/store.ts)).
- **Promise states supply their own types.** `promise(value, { loading, success, error })` automatically sets `loading`, then `success` or `error`, overriding any `type` in state options. Loading does not auto-dismiss; settlement restores the state's timeout or the Provider default. Success/error may be callbacks; the return is a `Promise<Value>` preserving the result or rejection, not a toast ID. Await/catch the returned promise. [Docs: promise](https://base-ui.com/react/components/toast#promise-method), installed `store.mjs:240–270` and timer logic at `144–145`, `187–205`.
- **Strings mean descriptions, not titles.** Native promise states allow strings and callbacks returning strings; `resolvePromiseOptions.mjs:1–14` converts these to `{ description: … }`. Recount's required-title contract should therefore accept only object states/callbacks returning objects. Use native **update options**, not add options, as the state base: promise configuration has no public `id` option. [Docs: promise options](https://base-ui.com/react/components/toast#promise-method), [resolver source](https://github.com/mui/base-ui/blob/v1.8.0/packages/react/src/toast/utils/resolvePromiseOptions.ts).

## What native typing can and cannot do

Installed `useToastManager.d.ts:7–104` exports `ToastObject`, `ToastManagerAddOptions`, `ToastManagerUpdateOptions`, `ToastManagerPromiseOptions`, and `UseToastManagerReturnValue`. `createToastManager.d.ts:6–11` exports `ToastManager`. Their `Data` parameter describes **custom data only**; it cannot constrain `title` or `type`. Native titles/types are optional. [Docs: additional types](https://base-ui.com/react/components/toast#additional-types).

**Extend native option interfaces** to require/narrow fields; their other options remain inherited. Promise options can also extend the native interface with narrower object-only states. A required title should use `NonNullable<ReactNode>` if null/undefined must be rejected; a required `ReactNode` property alone still permits them. This does not guarantee visible/nonempty content: `false` and empty strings remain valid React nodes.

**Do not extend/intersect a native manager to restrict its input methods.** Under strict function checking, a manager accepting only titled success/error options cannot fulfill the Provider's native manager contract, which allows broader input. `interface Restricted extends NativeToastManager` with narrowed `add` fails; `NativeToastManager & { add: … }` retains the broad callable signature and lets invalid additions through. Broad native methods can safely be exposed through narrower signatures in the other direction. These are TypeScript assignability constraints, not a Base UI feature gap.

## Recommended implementation

**Keep Provider native and restrict the caller-facing commands once.** If external creation is unnecessary, omit the factory entirely. If it is necessary, keep an explicit native Provider handle rather than disguising a restricted facade as a native manager with a Symbol or cast. This small helper infers its return type; no copied manager interface is needed:

```ts
// Native* below are aliases of the exported Base UI option types.
interface ToastOptions<D extends object = object> extends NativeAddOptions<D> {
  title: NonNullable<ReactNode>;
  type: "success" | "error";
}

interface ToastUpdates<
  D extends object = object,
> extends NativeUpdateOptions<D> {
  title?: NonNullable<ReactNode>;
  type?: "success" | "error";
}

interface PromiseState<D extends object = object> extends Omit<
  NativeUpdateOptions<D>,
  "type"
> {
  title: NonNullable<ReactNode>;
  type?: never; // Base UI owns the loading/success/error transitions.
}

interface ToastPromiseOptions<
  V,
  D extends object = object,
> extends NativePromiseOptions<V, D> {
  loading: PromiseState<D>;
  success: PromiseState<D> | ((value: V) => PromiseState<D>);
  error: PromiseState<D> | ((error: unknown) => PromiseState<D>);
}

function toastCommands<D extends object>(
  manager: Omit<UseToastManagerReturnValue<D>, "toasts">
) {
  return {
    close: manager.close,
    add<T extends D = D>(options: ToastOptions<T>) {
      return manager.add(options);
    },
    update<T extends D = D>(
      id: string,
      options: ToastUpdates<T> | ((toast: ToastObject<T>) => ToastUpdates<T>)
    ) {
      return manager.update(id, options);
    },
    promise<V, T extends D = D>(
      value: Promise<V>,
      options: ToastPromiseOptions<V, T>
    ) {
      return manager.promise(value, options);
    },
  };
}

export function useToastManager<D extends object = object>() {
  const manager = ToastPrimitive.useToastManager<D>();
  return { toasts: manager.toasts, ...toastCommands<D>(manager) };
}

export function createToastManager<D extends object = object>() {
  const toastManager = ToastPrimitive.createToastManager<D>();
  return { toastManager, ...toastCommands<D>(toastManager) };
}
```

Usage: `const notifications = createToastManager()` once; `<ToastProvider toastManager={notifications.toastManager}>`; `notifications.add({ title: "Saved", type: "success" })`. Provider remains a normal passthrough with native props. Promise usage: `await notifications.promise(save(), { loading: { title: "Saving…" }, success: { title: "Saved" }, error: { title: "Save failed" } })`; no explicit state types and no custom promise implementation.

The explicit `<D>` on `toastCommands<D>(manager)` matters: inference through the native generic method signatures can otherwise fall back to `object`, losing custom-data typing. Updates remain sparse and use native callback objects; do not claim that every native `ToastObject` has a title or that its type excludes loading. The native Provider handle deliberately remains broad; callers should use the restricted commands, not that handle, for notifications. This is a compile-time API convention, not runtime validation.

**If retaining the exact existing factory/Provider API is mandatory**, a separate native handle must still be conveyed somehow, or the Provider must deliberately widen the restricted methods. The explicit property above is the straightforward tradeoff. Silently dropping factory restrictions, retaining broad intersection overloads, or casting a narrowed facade back to the native interface is not equivalent enforcement.

## Verification and limits

An isolated strict TypeScript 7.0.2 check against the installed declarations verified the proposal: native Provider assignment succeeds; callback `data` and promise result inference survive; missing title/type, ordinary `loading`, string promise states, and title-less success states fail. A separate check confirmed that narrowing `add` by extending the native manager fails. Temporary checks lived outside the repository; no permanent tests were added. Runtime behavior findings come from installed source inspection, not browser execution. The helper creates thin forwarding functions, not an alternative toast store; identity optimization should be driven by actual consumer needs, not added speculatively.
