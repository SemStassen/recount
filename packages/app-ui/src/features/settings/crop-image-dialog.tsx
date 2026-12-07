import type { AvatarProps } from "@recount/ui/avatar";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import { Icons } from "@recount/ui/icons";
import { Slider } from "@recount/ui/slider";
import { $color, $radius, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { Effect } from "effect";
import { useRef, useState } from "react";
import Cropper from "react-easy-crop";
import type { Area, Point } from "react-easy-crop";

import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { PendingLabel } from "#components/pending-label.tsx";
import type { WorkspaceUiServices } from "#runtime/ui-services.ts";
import { usePendingRunner, useWorkspaceRunner } from "#runtime/use-runner.ts";
import type { ToastedFailure } from "#runtime/with-exit-toast.ts";
import type { ImageCrop } from "#utils/crop-image.ts";

const minZoom = 1;

const maxZoom = 3;

const zoomStep = 0.1;

const styles = stylex.create({
  stage: {
    borderRadius: $radius.md,
    overflow: "hidden",
    backgroundColor: $color.muted,
    position: "relative",
    height: 320,
  },
  zoomControls: {
    gap: $spacing[2],
    paddingBlock: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
  rotateButton: {
    insetBlockStart: $spacing[2],
    insetInlineEnd: $spacing[2],
    position: "absolute",
    zIndex: 1,
  },
});

interface ImageCropperProps {
  imageUrl: string;
  shape: NonNullable<AvatarProps["shape"]>;
  isPending: boolean;
  onSave: (crop: ImageCrop) => void;
}

function ImageCropper({
  imageUrl,
  shape,
  isPending,
  onSave,
}: ImageCropperProps) {
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(minZoom);
  const [rotation, setRotation] = useState(0);
  // Read only on save, so updates while dragging do not re-render.
  const areaRef = useRef<Area | null>(null);

  const changeZoom = (next: number) => {
    setZoom(Math.min(maxZoom, Math.max(minZoom, next)));
  };

  return (
    <>
      <DialogBody>
        <div {...stylex.props(styles.stage)}>
          <Cropper
            image={imageUrl}
            crop={crop}
            zoom={zoom}
            rotation={rotation}
            minZoom={minZoom}
            maxZoom={maxZoom}
            aspect={1}
            cropShape={shape === "circle" ? "round" : "rect"}
            showGrid={false}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, croppedAreaPixels) => {
              areaRef.current = croppedAreaPixels;
            }}
          />
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            xstyle={styles.rotateButton}
            onClick={() => {
              setRotation((current) => (current + 90) % 360);
            }}
          >
            <Icons.Rotate />
          </Button>
        </div>
        <div {...stylex.props(styles.zoomControls)}>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              changeZoom(zoom - zoomStep);
            }}
          >
            <Icons.Minus />
          </Button>
          <Slider
            value={zoom}
            min={minZoom}
            max={maxZoom}
            step={0.01}
            onValueChange={setZoom}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              changeZoom(zoom + zoomStep);
            }}
          >
            <Icons.Plus />
          </Button>
        </div>
      </DialogBody>
      <DialogFooter>
        <DialogClose
          render={
            <Button type="button" variant="ghost">
              {isPending ? "Close" : "Cancel"}
            </Button>
          }
        />
        <Button
          variant="primary"
          disabled={isPending}
          aria-busy={isPending}
          onClick={() => {
            if (areaRef.current === null) {
              return;
            }

            onSave({ area: areaRef.current, rotation });
          }}
        >
          <PendingLabel isPending={isPending}>Save</PendingLabel>
        </Button>
      </DialogFooter>
    </>
  );
}

interface CropImageDialogProps {
  /** The picked image; the dialog is open while it is set. */
  imageUrl: string | null;
  shape: NonNullable<AvatarProps["shape"]>;
  onCancel: () => void;
  onSave: (
    crop: ImageCrop
  ) => Effect.Effect<unknown, ToastedFailure, WorkspaceUiServices>;
}

export function CropImageDialog({
  imageUrl,
  shape,
  onCancel,
  onSave,
}: CropImageDialogProps) {
  const [runEffect, isPending] = usePendingRunner(useWorkspaceRunner());

  return (
    <Dialog
      open={imageUrl != null}
      onOpenChange={(open) => {
        if (!open) {
          onCancel();
        }
      }}
    >
      <AppDialogContent>
        <DialogHeader>
          <DialogTitle>Crop image</DialogTitle>
        </DialogHeader>
        {imageUrl != null && (
          <ImageCropper
            imageUrl={imageUrl}
            shape={shape}
            isPending={isPending}
            onSave={(crop) => {
              void runEffect(onSave(crop));
            }}
          />
        )}
      </AppDialogContent>
    </Dialog>
  );
}
