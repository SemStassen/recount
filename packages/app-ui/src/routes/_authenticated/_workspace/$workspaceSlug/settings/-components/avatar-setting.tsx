import type { FileId } from "@recount/kernel";
import type { AvatarProps } from "@recount/ui/avatar";
import { Button } from "@recount/ui/button";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Exit } from "effect";
import { useRef, useState } from "react";
import type { Area } from "react-easy-crop";

import { uploadAvatarMutation } from "#atoms/files.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtom } from "#hooks/workspace-atoms.ts";

import { EditAvatarDialog } from "./edit-avatar-dialog.tsx";
import { SettingsGroupRow } from "./settings-group.tsx";

interface PickedImage {
  readonly file: File;
  readonly url: string;
}

interface AvatarSettingProps {
  label: string;
  /** The title of the dialog that crops a picked image. */
  editTitle: string;
  imageUrl: string | null;
  name: string;
  shape: NonNullable<AvatarProps["shape"]>;
  onChange: (fileId: FileId | null) => void;
}

export function AvatarSetting({
  label,
  editTitle,
  imageUrl,
  name,
  shape,
  onChange,
}: AvatarSettingProps) {
  const exitToast = useExitToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<PickedImage | null>(null);

  const [uploadResult, uploadAvatar] = useWorkspaceAtom(uploadAvatarMutation, {
    mode: "promiseExit",
  });

  const closeEditor = () => {
    if (picked !== null) {
      URL.revokeObjectURL(picked.url);
    }

    setPicked(null);
  };

  const handleSave = async (area: Area) => {
    if (picked === null) {
      return;
    }

    const exit = await uploadAvatar({ image: picked.file, area });

    exitToast(exit, {
      failure: "Couldn't upload this image",
      errorMessages: {
        "avatar/AvatarImageError":
          "Choose a PNG, JPEG or WebP file and try again.",
      },
    });

    if (Exit.isSuccess(exit)) {
      closeEditor();
      onChange(exit.value);
    }
  };

  return (
    <SettingsGroupRow label={label}>
      <div {...stylex.props(styles.controls)}>
        <AppAvatar imageUrl={imageUrl} name={name} shape={shape} size="lg" />
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          aria-label={label}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";

            if (file !== undefined) {
              setPicked({ file, url: URL.createObjectURL(file) });
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            inputRef.current?.click();
          }}
        >
          Upload
        </Button>
        {imageUrl != null && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              onChange(null);
            }}
          >
            Remove
          </Button>
        )}
      </div>
      <EditAvatarDialog
        imageUrl={picked?.url ?? null}
        title={editTitle}
        shape={shape}
        isSaving={uploadResult.waiting}
        onCancel={closeEditor}
        onSave={(area) => {
          void handleSave(area);
        }}
      />
    </SettingsGroupRow>
  );
}

const styles = stylex.create({
  controls: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
});
