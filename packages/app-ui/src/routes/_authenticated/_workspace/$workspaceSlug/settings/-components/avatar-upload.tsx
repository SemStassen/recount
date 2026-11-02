import type { FileId } from "@recount/kernel";
import type { AvatarProps } from "@recount/ui/avatar";
import { Button } from "@recount/ui/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Exit } from "effect";
import { useRef, useState } from "react";

import { uploadAvatarMutation } from "#atoms/files.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtom } from "#hooks/workspace-atoms.ts";

import { CropImageDialog } from "./crop-image-dialog.tsx";
import type { ImageCrop } from "./crop-image-dialog.tsx";

interface PickedImage {
  readonly file: File;
  readonly url: string;
}

interface AvatarUploadProps {
  imageUrl: string | null;
  name: string;
  shape: NonNullable<AvatarProps["shape"]>;
  onChange: (fileId: FileId | null) => void;
}

export function AvatarUpload({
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

  const handleSave = async (crop: ImageCrop) => {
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
    <>
      <Menu>
        <MenuTrigger
          render={
            <Button type="button" variant="ghost" xstyle={styles.trigger} />
          }
        >
          <AppAvatar imageUrl={imageUrl} name={name} shape={shape} size="lg" />
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem
            onClick={() => {
              inputRef.current?.click();
            }}
          >
            Upload image
          </MenuItem>
          {imageUrl != null && (
            <MenuItem
              onClick={() => {
                onChange(null);
              }}
            >
              Remove image
            </MenuItem>
          )}
        </MenuContent>
      </Menu>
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
      <CropImageDialog
        imageUrl={picked?.url ?? null}
        shape={shape}
        isSaving={uploadResult.waiting}
        onCancel={closeEditor}
        onSave={(crop) => {
          void handleSave(crop);
        }}
      />
    </>
  );
}

const styles = stylex.create({
  trigger: {
    padding: $spacing[1],
    gap: $spacing[1],
    height: "auto",
  },
});
