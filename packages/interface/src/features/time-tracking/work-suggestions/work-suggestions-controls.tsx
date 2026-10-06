import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { useToastManager } from "@recount/ui/toast";
import { spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Cause, Exit, Match, Option } from "effect";

import { useWorkSuggestions } from "./use-work-suggestions.ts";

export function WorkSuggestionsControls() {
  const toastManager = useToastManager();

  const { supported, isGenerating, canGenerate, generate, cancel } =
    useWorkSuggestions();

  const handleGenerate = async () => {
    if (!canGenerate) {
      return;
    }

    const toastId = toastManager.add({
      type: "loading",
      title: "Generating work suggestions",
      description: "Reading recorded activity…",
    });

    const exit = await generate((progress) => {
      toastManager.update(toastId, {
        description: Match.value(progress.phase).pipe(
          Match.when("reading", () => "Reading recorded activity…"),
          Match.when(
            "classifying",
            () =>
              `Classifying work: ${progress.completed} of ${progress.total} blocks`
          ),
          Match.when("complete", () => "Finalizing suggestions…"),
          Match.exhaustive
        ),
      });
    });

    if (exit === null) {
      toastManager.close(toastId);

      return;
    }

    if (Exit.isSuccess(exit)) {
      const count = exit.value.suggestions.length;
      toastManager.update(toastId, {
        type: "success",
        title: "Work suggestions ready",
        description:
          count === 0
            ? "No work suggestions found for this day."
            : "Suggestions ready to review in the calendar.",
        timeout: 5000,
      });

      return;
    }

    const failure = Option.getOrUndefined(Cause.findErrorOption(exit.cause));
    const reason = failure?.reason ?? "failed";
    toastManager.update(toastId, {
      type: "error",
      title:
        reason === "cancelled"
          ? "Generation cancelled"
          : "Could not generate work suggestions",
      description: null,
      timeout: reason === "cancelled" ? 5000 : 0,
    });
  };

  if (!supported) {
    return null;
  }

  return (
    <div {...stylex.props(styles.actions)}>
      {isGenerating && (
        <Button variant="ghost" size="sm" onClick={cancel}>
          Cancel
        </Button>
      )}
      <Button
        variant="ghost"
        size="sm"
        disabled={!canGenerate}
        onClick={handleGenerate}
      >
        <Icons.CursorMagicSelect /> {isGenerating ? "Generating…" : "Generate"}
      </Button>
    </div>
  );
}

const styles = stylex.create({
  actions: { gap: spacingVars[2], alignItems: "center", display: "flex" },
});
