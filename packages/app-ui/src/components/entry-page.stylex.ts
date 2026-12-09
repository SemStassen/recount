import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

export const entryPageStyles = stylex.create({
  root: {
    paddingBlock: $spacing[12],
    display: "flex",
    justifyContent: "center",
    height: "100%",
    width: "100%",
  },
  content: {
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    marginTop: "max(0px, 50svh - 240px)",
  },
});
