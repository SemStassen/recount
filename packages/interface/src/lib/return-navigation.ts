import { getRouteApi } from "@tanstack/react-router";

const rootRoute = getRouteApi("__root__");

export function useResumeNavigation() {
  const { redirect: returnTo } = rootRoute.useSearch();
  const navigate = rootRoute.useNavigate();

  return async () => {
    await navigate({ href: returnTo ?? "/" });
  };
}
