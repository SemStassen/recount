import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@recount/ui/breadcrumb";
import type {
  RegisteredRouter,
  ValidateLinkOptions,
} from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { Fragment } from "react";

interface AppBreadcrumbsProps<TLinks extends ReadonlyArray<unknown>> {
  /** Ancestors of the current page, outermost first. */
  links?: {
    [K in keyof TLinks]: {
      label: string;
      linkOptions: ValidateLinkOptions<RegisteredRouter, TLinks[K]>;
    };
  };
  page: string;
}

export function AppBreadcrumbs<
  const TLinks extends ReadonlyArray<unknown> = readonly [],
>({ links, page }: AppBreadcrumbsProps<TLinks>) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        {links?.map(({ label, linkOptions }) => (
          <Fragment key={label}>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link {...linkOptions} />}>
                {label}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
          </Fragment>
        ))}
        <BreadcrumbItem>
          <BreadcrumbPage>{page}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
