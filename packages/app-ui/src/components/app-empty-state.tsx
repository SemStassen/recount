import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@recount/ui/empty-state";

export interface AppEmptyStateProps extends Omit<
  React.ComponentProps<typeof Empty>,
  "children"
> {
  actions?: React.ReactNode;
  description?: React.ReactNode;
  title: React.ReactNode;
}

export function AppEmptyState({
  actions,
  description,
  title,
  ...props
}: AppEmptyStateProps) {
  return (
    <Empty {...props}>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        {description != null && (
          <EmptyDescription>{description}</EmptyDescription>
        )}
      </EmptyHeader>
      {actions != null && <EmptyContent>{actions}</EmptyContent>}
    </Empty>
  );
}
