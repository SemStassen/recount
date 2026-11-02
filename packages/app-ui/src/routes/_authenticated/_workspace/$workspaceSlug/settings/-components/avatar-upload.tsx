import type { FileId } from "@recount/kernel";
import type { AvatarProps } from "@recount/ui/avatar";
import { Button } from "@recount/ui/button";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Exit } from "effect";
import { useRef, useState } from "react";

import { uploadAvatarMutation } from "#atoms/files.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtom } from "#hooks/workspace-atoms.ts";

import { EditAvatarDialog } from "./edit-avatar-dialog.tsx";
import type { AvatarCrop } from "./edit-avatar-dialog.tsx";

interface PickedImage {
  readonly file: File;
  readonly url: string;
}

interface AvatarUploadProps {
  /** The title of the dialog that crops a picked image. */
  editTitle: string;
  imageUrl: string | null;
  name: string;
  shape: NonNullable<AvatarProps["shape"]>;
  onChange: (fileId: FileId | null) => void;
}

export function AvatarUpload({
  editTitle,
  imageUrl,
  name,
  shape,
  onChange,
}: AvatarUploadProps) {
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

  const handleSave = async (crop: AvatarCrop) => {
    if (picked === null) {
      return;
    }

    const exit = await uploadAvatar({ image: picked.file, ...crop });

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
    <div {...stylex.props(styles.controls)}>
      <AppAvatar imageUrl={imageUrl} name={name} shape={shape} size="lg" />
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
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
        {imageUrl == null ? "Upload" : "Change"}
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
      <EditAvatarDialog
        imageUrl={picked?.url ?? null}
        title={editTitle}
        shape={shape}
        isSaving={uploadResult.waiting}
        onCancel={closeEditor}
        onSave={(crop) => {
          void handleSave(crop);
        }}
      />
    </div>
  );
}

const styles = stylex.create({
  controls: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
});
