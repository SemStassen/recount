import { getRouteApi } from "@tanstack/react-router";

const rootRoute = getRouteApi("__root__");

export function useResumeNavigation() {
  const { redirect: returnTo } = rootRoute.useSearch();
  const navigate = rootRoute.useNavigate();

  return async () => {
    // Read the newly established session before authenticated route loaders run.
    await navigate({ href: returnTo ?? "/", reloadDocument: true });
  };
}
