import type { FileId } from "@recount/kernel";
import { avatarShapeStyles } from "@recount/ui/avatar";
import type { AvatarProps } from "@recount/ui/avatar";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuPrimitive } from "@recount/ui/menu";
import { focusStyles } from "@recount/ui/mixins.stylex";
import { $duration } from "@recount/ui/tokens.stylex";
import { Tooltip, TooltipContent, TooltipTrigger } from "@recount/ui/tooltip";
import * as stylex from "@stylexjs/stylex";
import { Effect, Exit } from "effect";
import { useRef, useState } from "react";

import { uploadAvatarMutation } from "#atoms/file.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { useRunEffect } from "#hooks/use-run-effect.ts";
import { showExitToast } from "#runtime/action-services.ts";
import type { ActionServices } from "#runtime/action-services.ts";

import { CropImageDialog } from "./crop-image-dialog.tsx";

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
  ) => Effect.Effect<void, never, ActionServices>;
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

export function AvatarUpload({
  imageUrl,
  name,
  shape,
  onChange,
}: AvatarUploadProps) {
  const runEffect = useRunEffect();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pickedImage, setPickedImage] = useState<PickedImage | null>(null);

  const closeCropDialog = () => {
    if (pickedImage !== null) {
      URL.revokeObjectURL(pickedImage.url);
    }

    setPickedImage(null);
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
        onCancel={closeCropDialog}
        onSave={Effect.fnUntraced(function* (crop) {
          if (pickedImage === null) {
            return;
          }

          const exit = yield* Effect.exit(
            uploadAvatarMutation({ image: pickedImage.file, ...crop })
          );

          yield* showExitToast(exit, {
            failure: "Couldn't upload this image",
            errorMessages: {
              "image/CropImageError":
                "Choose a PNG, JPEG or WebP file and try again.",
            },
          });

          if (Exit.isSuccess(exit)) {
            closeCropDialog();
            yield* onChange(exit.value);
          }
        })}
      />
    </>
  );
}
