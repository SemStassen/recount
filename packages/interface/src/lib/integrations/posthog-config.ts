import { HttpUrlString } from "@recount/kernel";
import { Schema } from "effect";

export const PostHogConfig = Schema.Struct({
  VITE_POSTHOG_KEY: Schema.NonEmptyString,
  VITE_POSTHOG_HOST: HttpUrlString,
});
