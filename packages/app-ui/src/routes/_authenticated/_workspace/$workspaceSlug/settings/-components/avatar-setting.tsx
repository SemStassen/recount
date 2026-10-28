import type { FileId, WorkspaceId } from "@recount/kernel";
import type { AvatarProps } from "@recount/ui/avatar";
import { Button } from "@recount/ui/button";
import { useToastManager } from "@recount/ui/toast";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useRef } from "react";

import { AppAvatar } from "#components/app-avatar.tsx";
import { useUploadFile } from "#hooks/use-upload-file.ts";
import { makeAvatarImage } from "#lib/avatar-image.ts";

import { SettingsGroupRow } from "./settings-group.tsx";

interface AvatarSettingProps {
  label: string;
  workspaceId: WorkspaceId;
  fileId: FileId | null;
  name: string;
  shape: NonNullable<AvatarProps["shape"]>;
  isSaving: boolean;
  onChange: (fileId: FileId | null) => void;
}

export function AvatarSetting({
  label,
  workspaceId,
  fileId,
  name,
  shape,
  isSaving,
  onChange,
}: AvatarSettingProps) {
  const toastManager = useToastManager();
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadFile = useUploadFile();

  const handleFile = async (file: File) => {
    try {
      onChange(await uploadFile(await makeAvatarImage(file)));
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
        <AppAvatar
          workspaceId={workspaceId}
          fileId={fileId}
          name={name}
          shape={shape}
          size="lg"
        />
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden={true}
          aria-label={label}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";

            if (file !== undefined) {
              void handleFile(file);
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
        {fileId != null && (
          <Button
            type="button"
            variant="ghost"
            disabled={isSaving}
            onClick={() => {
              onChange(null);
            }}
          >
            Remove
          </Button>
        )}
      </div>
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
