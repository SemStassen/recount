import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@recount/ui/empty-state";

export interface AppEmptyStateProps extends Omit<
  React.ComponentProps<typeof Empty>,
  "children"
> {
  actions?: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  title: React.ReactNode;
}

export function AppEmptyState({
  actions,
  description,
  icon,
  title,
  ...props
}: AppEmptyStateProps) {
  return (
    <Empty {...props}>
      {icon !== undefined && icon !== null && (
        <EmptyMedia aria-hidden="true">{icon}</EmptyMedia>
      )}
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        {description !== undefined && description !== null && (
          <EmptyDescription>{description}</EmptyDescription>
        )}
      </EmptyHeader>
      {actions !== undefined && actions !== null && (
        <EmptyContent>{actions}</EmptyContent>
      )}
    </Empty>
  );
}
