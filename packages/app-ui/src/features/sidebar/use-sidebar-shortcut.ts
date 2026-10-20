import { useAtomSet } from "@effect/atom-react";
import { useEffect } from "react";

import { sidebarOpenAtom } from "./sidebar-state.ts";

/** Toggles the sidebar with `[`, like Linear, unless the user is typing. */
export function useSidebarShortcut() {
  const setIsOpen = useAtomSet(sidebarOpenAtom);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key !== "[" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isTypingTarget(event.target)
      ) {
        return;
      }

      event.preventDefault();
      setIsOpen((isOpen) => !isOpen);
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [setIsOpen]);
}

function isTypingTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest("input, textarea, select, [role='combobox']") !== null)
  );
}
