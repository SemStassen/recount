import type { FileId } from "@recount/kernel";
import { avatarShapeStyles } from "@recount/ui/avatar";
import type { AvatarProps } from "@recount/ui/avatar";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuPrimitive } from "@recount/ui/menu";
import { focusStyles } from "@recount/ui/mixins.stylex";
import { $color, $duration, $easing } from "@recount/ui/tokens.stylex";
import { Tooltip, TooltipContent, TooltipTrigger } from "@recount/ui/tooltip";
import * as stylex from "@stylexjs/stylex";
import { Effect } from "effect";
import { useRef, useState } from "react";

import { uploadAvatarRequest } from "#atoms/file.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import type { WorkspaceUiServices } from "#runtime/ui-services.ts";
import { useWorkspaceRunner } from "#runtime/use-runner.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";
import type { ToastedFailure } from "#runtime/with-exit-toast.ts";
import type { ImageCrop } from "#utils/crop-image.ts";

import { CropImageDialog } from "./crop-image-dialog.tsx";

interface UploadAndChangeAvatarOptions {
  readonly image: File;
  readonly crop: ImageCrop;
  readonly closeCropDialog: () => void;
  readonly onChange: AvatarUploadProps["onChange"];
}

const uploadAndChangeAvatar = Effect.fnUntraced(function* ({
  image,
  crop,
  closeCropDialog,
  onChange,
}: UploadAndChangeAvatarOptions) {
  const fileId = yield* withExitToast(uploadAvatarRequest({ image, ...crop }), {
    failure: "Couldn't upload this image",
    errorMessages: {
      "image/CropImageError": "Choose a PNG, JPEG or WebP file and try again.",
    },
  });

  closeCropDialog();

  yield* onChange(fileId);
});

interface PickedImage {
  readonly file: File;
  readonly url: string;
}

interface AvatarUploadProps {
  imageUrl: string | null;
  name: string;
  shape: NonNullable<AvatarProps["shape"]>;
  onChange: (
    fileId: FileId | null
  ) => Effect.Effect<unknown, ToastedFailure, WorkspaceUiServices>;
}

const styles = stylex.create({
  trigger: {
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    cursor: "pointer",
    display: "inline-flex",
    position: "relative",
  },
  overlay: {
    inset: 0,
    borderRadius: "inherit",
    alignItems: "center",
    backgroundColor: $color.backdrop,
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
    transitionTimingFunction: $easing.standard,
  },
});

export function AvatarUpload({
  imageUrl,
  name,
  shape,
  onChange,
}: AvatarUploadProps) {
  const runEffect = useWorkspaceRunner();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pickedImage, setPickedImage] = useState<PickedImage | null>(null);

  const closeCropDialog = (image: PickedImage) => {
    URL.revokeObjectURL(image.url);
    setPickedImage((current) => (current === image ? null : current));
  };

  const triggerProps = stylex.props(
    styles.trigger,
    focusStyles.ring,
    avatarShapeStyles[shape],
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
                  void runEffect(onChange(null));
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
        hidden={true}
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
        onCancel={() => {
          if (pickedImage !== null) {
            closeCropDialog(pickedImage);
          }
        }}
        onSave={(crop) =>
          pickedImage === null
            ? Effect.void
            : uploadAndChangeAvatar({
                image: pickedImage.file,
                crop,
                closeCropDialog: () => {
                  closeCropDialog(pickedImage);
                },
                onChange,
              })
        }
      />
    </>
  );
}
