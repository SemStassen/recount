import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { useWorkSuggestions } from "./use-work-suggestions.ts";

export function WorkSuggestionsControls() {
  const { supported, isGenerating, canGenerate, generate, cancel } =
    useWorkSuggestions();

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
        onClick={generate}
      >
        <Icons.CursorMagicSelect /> {isGenerating ? "Generating…" : "Generate"}
      </Button>
    </div>
  );
}

const styles = stylex.create({
  actions: { gap: spacingVars[2], alignItems: "center", display: "flex" },
});
