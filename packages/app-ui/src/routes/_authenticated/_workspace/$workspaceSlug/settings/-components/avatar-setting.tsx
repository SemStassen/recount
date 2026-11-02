import type { FileId } from "@recount/kernel";
import type { AvatarProps } from "@recount/ui/avatar";
import { Button } from "@recount/ui/button";
import { useToastManager } from "@recount/ui/toast";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useRef, useState } from "react";
import type { Area } from "react-easy-crop";

import { AppAvatar } from "#components/app-avatar.tsx";
import { useUploadFile } from "#hooks/use-upload-file.ts";
import { makeAvatarImage } from "#lib/avatar-image.ts";

import { EditAvatarDialog } from "./edit-avatar-dialog.tsx";
import { SettingsGroupRow } from "./settings-group.tsx";

interface PickedImage {
  readonly file: File;
  readonly url: string;
}

interface AvatarSettingProps {
  label: string;
  imageUrl: string | null;
  name: string;
  shape: NonNullable<AvatarProps["shape"]>;
  onChange: (fileId: FileId | null) => Promise<void>;
}

export function AvatarSetting({
  label,
  imageUrl,
  name,
  shape,
  onChange,
}: AvatarSettingProps) {
  const toastManager = useToastManager();
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadFile = useUploadFile();
  const [picked, setPicked] = useState<PickedImage | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const save = async (fileId: FileId | null) => {
    setIsSaving(true);

    try {
      await onChange(fileId);
    } finally {
      setIsSaving(false);
    }
  };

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

    try {
      const image = await makeAvatarImage(picked.file, area);

      const fileId = await uploadFile(image);
      closeEditor();
      void save(fileId);
    } catch {
      toastManager.add({
        type: "error",
        title: "Couldn't upload this image",
        description: "Choose a PNG, JPEG or WebP file and try again.",
      });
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
          disabled={isSaving}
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
            disabled={isSaving}
            onClick={() => {
              void save(null);
            }}
          >
            Remove
          </Button>
        )}
      </div>
      <EditAvatarDialog
        imageUrl={picked?.url ?? null}
        title={`Edit ${label.toLowerCase()}`}
        shape={shape}
        onCancel={closeEditor}
        onSave={handleSave}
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
