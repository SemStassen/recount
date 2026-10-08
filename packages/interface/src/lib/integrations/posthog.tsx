import { PostHogProvider as BasePostHogProvider } from "@posthog/react";
import { posthog } from "posthog-js";
import type { ReactNode } from "react";

// oxlint-disable-next-line recount/no-direct-env -- Vite injects this browser-only integration configuration at build time.
const posthogKey = import.meta.env.VITE_POSTHOG_KEY;

const posthogHost =
  // oxlint-disable-next-line recount/no-direct-env -- Vite injects this browser-only integration configuration at build time.
  import.meta.env.VITE_POSTHOG_HOST ?? "https://us.i.posthog.com";

if (
  typeof window !== "undefined" &&
  posthogKey !== undefined &&
  posthogKey !== ""
) {
  posthog.init(posthogKey, {
    api_host: posthogHost,
    person_profiles: "identified_only",
    capture_pageview: false,
    defaults: "2025-11-30",
  });
}

interface PostHogProviderProps {
  children: ReactNode;
}

export function PostHogProvider({ children }: PostHogProviderProps) {
  return <BasePostHogProvider client={posthog}>{children}</BasePostHogProvider>;
}
