import type { FileId } from "@recount/kernel";
import type { AvatarProps } from "@recount/ui/avatar";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuPrimitive } from "@recount/ui/menu";
import { $color, $duration, $radius } from "@recount/ui/tokens.stylex";
import { Tooltip, TooltipContent, TooltipTrigger } from "@recount/ui/tooltip";
import * as stylex from "@stylexjs/stylex";
import { Exit } from "effect";
import { useRef, useState } from "react";

import { uploadAvatarMutation } from "#atoms/files.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtom } from "#hooks/workspace-atoms.ts";
import type { ImageCrop } from "#lib/crop-image.ts";

import { CropImageDialog } from "./crop-image-dialog.tsx";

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
  const [pickedImage, setPickedImage] = useState<PickedImage | null>(null);

  const [uploadResult, uploadAvatar] = useWorkspaceAtom(uploadAvatarMutation, {
    mode: "promiseExit",
  });

  const closeCropDialog = () => {
    if (pickedImage !== null) {
      URL.revokeObjectURL(pickedImage.url);
    }

    setPickedImage(null);
  };

  const handleSave = async (crop: ImageCrop) => {
    if (pickedImage === null) {
      return;
    }

    const exit = await uploadAvatar({ image: pickedImage.file, ...crop });

    exitToast(exit, {
      failure: "Couldn't upload this image",
      errorMessages: {
        "image/CropImageError":
          "Choose a PNG, JPEG or WebP file and try again.",
      },
    });

    if (Exit.isSuccess(exit)) {
      closeCropDialog();
      onChange(exit.value);
    }
  };

  const triggerProps = stylex.props(
    styles.trigger,
    shapeStyles[shape],
    stylex.defaultMarker()
  );

  const triggerContent = (
    <>
      <AppAvatar imageUrl={imageUrl} name={name} shape={shape} size="lg" />
      <span {...stylex.props(styles.overlay)}>
        {imageUrl == null ? <Icons.Plus size={18} /> : <Icons.Edit size={18} />}
      </span>
    </>
  );

  return (
    <>
      <Tooltip>
        {imageUrl == null ? (
          <TooltipTrigger
            render={
              <button
                type="button"
                {...triggerProps}
                onClick={() => {
                  inputRef.current?.click();
                }}
              />
            }
          >
            {triggerContent}
          </TooltipTrigger>
        ) : (
          <Menu>
            <TooltipTrigger
              render={<MenuPrimitive.Trigger {...triggerProps} />}
            >
              {triggerContent}
            </TooltipTrigger>
            <MenuContent align="end">
              <MenuItem
                onClick={() => {
                  inputRef.current?.click();
                }}
              >
                Upload image
              </MenuItem>
              <MenuItem
                onClick={() => {
                  onChange(null);
                }}
              >
                Remove image
              </MenuItem>
            </MenuContent>
          </Menu>
        )}
        <TooltipContent>
          {imageUrl == null ? "Upload image" : "Change image"}
        </TooltipContent>
      </Tooltip>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";

          if (file !== undefined) {
            setPickedImage({ file, url: URL.createObjectURL(file) });
          }
        }}
      />
      <CropImageDialog
        imageUrl={pickedImage?.url ?? null}
        shape={shape}
        isSaving={uploadResult.waiting}
        onCancel={closeCropDialog}
        onSave={(crop) => {
          void handleSave(crop);
        }}
      />
    </>
  );
}

const styles = stylex.create({
  trigger: {
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    cursor: "pointer",
    display: "inline-flex",
    outlineColor: $color.ring,
    outlineOffset: 2,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    position: "relative",
  },
  overlay: {
    inset: 0,
    borderRadius: "inherit",
    alignItems: "center",
    backgroundColor: "rgb(7 11 18 / 0.5)",
    color: "white",
    display: "flex",
    justifyContent: "center",
    opacity: {
      default: 0,
      [stylex.when.ancestor(":focus-visible")]: 1,
      [stylex.when.ancestor(":hover")]: 1,
    },
    position: "absolute",
    transitionDuration: $duration.fast,
    transitionProperty: "opacity",
  },
});

// Match the avatar's shape so the overlay and focus ring follow its outline.
const shapeStyles = stylex.create({
  circle: {
    borderRadius: $radius.full,
  },
  square: {
    borderRadius: "25%",
  },
});
