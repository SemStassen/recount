import { getRouteApi } from "@tanstack/react-router";

const rootRoute = getRouteApi("__root__");

export function useResumeNavigationOptions() {
  const { redirect: returnTo } = rootRoute.useSearch();

  // Read the newly established session before authenticated route loaders run.
  return { href: returnTo ?? "/", reloadDocument: true };
}
