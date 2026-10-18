import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { useToastManager } from "@recount/ui/toast";
import { use, useEffectEvent, useLayoutEffect, useMemo, useRef } from "react";
import type { MouseEvent, PointerEvent as ReactPointerEvent } from "react";

import {
  listTimeEntriesQuery,
  updateTimeEntryMutation,
} from "#atoms/time-tracking.ts";
import {
  useWorkspaceAtomRefresh,
  useWorkspaceAtomSet,
  useWorkspaceId,
} from "#hooks/workspace-atoms.ts";

import {
  getCalendarPointerTarget,
  readCalendarHit,
} from "./calendar-hit-test.ts";
import { calendarInteractionAtoms } from "./calendar-interaction-atoms.ts";
import { calendarProjectionsAtom } from "./calendar-interaction-state.ts";
import { startDragAutoscroll } from "./drag/autoscroll.ts";
import { startPointerDrag } from "./drag/pointer-drag.ts";
import type { DragPointerEvent } from "./drag/pointer-session.ts";

/** DOM lifetimes only; editor and gesture policy live in registry-backed transitions. */
export function useCalendarInteraction() {
  const registry = use(RegistryContext);
  const workspaceId = useWorkspaceId();
  const model = calendarInteractionAtoms(workspaceId);
  const scope = useAtomValue(model.view, (state) => state.scope);
  const phase = useAtomValue(model.view, (state) => state.draft?.phase);
  const status = useAtomValue(model.view, (state) => state.status);
  const projections = useAtomValue(calendarProjectionsAtom);

  const updateEntry = useWorkspaceAtomSet(updateTimeEntryMutation, {
    mode: "promiseExit",
  });

  const refreshEntries = useWorkspaceAtomRefresh(listTimeEntriesQuery);
  const toast = useToastManager();

  const actions = useMemo(
    () => model.bind(registry, updateEntry),
    [registry, model, updateEntry]
  );

  const root = useRef<HTMLElement>(null);
  const pointer = useRef<ReturnType<typeof startPointerDrag> | null>(null);
  const scroll = useRef<ReturnType<typeof startDragAutoscroll> | null>(null);
  const point = useRef<DragPointerEvent | null>(null);
  const suppressClick = useRef(false);

  function stop() {
    pointer.current?.stop();
    scroll.current?.stop();
    pointer.current = null;
    scroll.current = null;
  }

  const stopFromEffect = useEffectEvent(stop);
  useLayoutEffect(() => {
    const unmount = actions.mount(scope);

    return () => {
      stopFromEffect();
      unmount();
    };
  }, [actions, scope]);

  function hit(next: { readonly clientX: number; readonly clientY: number }) {
    return readCalendarHit(root.current, projections, next);
  }

  function move(next: DragPointerEvent) {
    point.current = next;

    if (!actions.propose(hit(next))) {
      stop();
    }
  }

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (
      event.button !== 0 ||
      !event.isPrimary ||
      event.pointerType === "touch"
    ) {
      return;
    }

    suppressClick.current = false;
    const target = getCalendarPointerTarget(event.target, event.currentTarget);
    const initialHit = hit(event);

    if (!target || !initialHit || !actions.begin(target, initialHit)) {
      return;
    }

    point.current = event.nativeEvent;
    pointer.current = startPointerDrag({
      target: window,
      capture: event.currentTarget,
      press: event.nativeEvent,
      onStart(next) {
        point.current = next;
        suppressClick.current = true;
        actions.activate();
        scroll.current = startDragAutoscroll({
          startedAt: next.timeStamp,
          scroller: () =>
            root.current?.querySelector<HTMLElement>(
              "[data-calendar-scroll]"
            ) ?? null,
          point: () => point.current ?? next,
          canScroll: (position) => hit(position) !== null,
          onFrame: (position) => {
            const valid = actions.propose(hit(position));

            if (!valid) {
              stop();
            }

            return valid;
          },
        });
      },
      onMove: move,
      onRelease(next, isActive) {
        stop();

        if (!isActive) {
          actions.cancel();

          return;
        }

        void release(next);
      },
      onCancel(reason) {
        stop();
        actions.cancel(
          {
            escape: "Drag cancelled: Escape pressed.",
            blur: "Drag cancelled: window lost focus.",
            pointer: "Drag cancelled: browser pointer cancellation.",
          }[reason]
        );
      },
    });
  }

  async function release(next: DragPointerEvent) {
    const outcome = await actions.release(hit(next));

    if (outcome !== "failed") {
      return;
    }

    refreshEntries();
    toast.add({
      type: "error",
      title: "Couldn't save time entry",
      description: "Check the refreshed calendar before trying again.",
    });
  }

  function onClickCapture(event: MouseEvent<HTMLElement>) {
    if (suppressClick.current && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
      suppressClick.current = false;
    }
  }

  return {
    phase,
    status,
    rootProps: { ref: root, onPointerDown, onClickCapture },
  };
}
