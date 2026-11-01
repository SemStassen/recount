import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";

interface EntityPageActionsProps {
  isArchived: boolean;
  onArchive: () => void;
  onUnarchive: () => void;
  onDelete: () => void;
}

/** The header actions of a Client, Project or Activity page. */
export function EntityPageActions({
  isArchived,
  onArchive,
  onUnarchive,
  onDelete,
}: EntityPageActionsProps) {
  return (
    <>
      {isArchived ? (
        <Button variant="ghost" onClick={onUnarchive}>
          <Icons.Unarchive />
          Unarchive
        </Button>
      ) : (
        <Button variant="ghost" onClick={onArchive}>
          <Icons.Archive />
          Archive
        </Button>
      )}
      <Button variant="ghost" onClick={onDelete}>
        <Icons.Delete />
        Delete
      </Button>
    </>
  );
}
