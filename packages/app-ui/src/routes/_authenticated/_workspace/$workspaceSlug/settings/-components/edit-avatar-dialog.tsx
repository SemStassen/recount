import type { AvatarProps } from "@recount/ui/avatar";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import { Icons } from "@recount/ui/icons";
import { Slider } from "@recount/ui/slider";
import { $color, $radius, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useState } from "react";
import Cropper from "react-easy-crop";
import type { Area, Point } from "react-easy-crop";

const minZoom = 1;

const maxZoom = 3;

const zoomStep = 0.1;

const centered: Point = { x: 0, y: 0 };

/** The part of the picked image that becomes the avatar. */
export interface AvatarCrop {
  readonly area: Area;
  /** Clockwise, in degrees. */
  readonly rotation: number;
}

interface EditAvatarDialogProps {
  /** The picked image; the dialog is open while it is set. */
  imageUrl: string | null;
  title: string;
  shape: NonNullable<AvatarProps["shape"]>;
  isSaving: boolean;
  onCancel: () => void;
  onSave: (crop: AvatarCrop) => void;
}

/** Lets the user pan, zoom and rotate a picked image before it becomes the avatar. */
export function EditAvatarDialog({
  imageUrl,
  title,
  shape,
  isSaving,
  onCancel,
  onSave,
}: EditAvatarDialogProps) {
  return (
    <Dialog
      open={imageUrl != null}
      onOpenChange={(open) => {
        if (!open) {
          onCancel();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {imageUrl != null && (
          <AvatarCropper
            imageUrl={imageUrl}
            shape={shape}
            isSaving={isSaving}
            onSave={onSave}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface AvatarCropperProps {
  imageUrl: string;
  shape: NonNullable<AvatarProps["shape"]>;
  isSaving: boolean;
  onSave: (crop: AvatarCrop) => void;
}

function AvatarCropper({
  imageUrl,
  shape,
  isSaving,
  onSave,
}: AvatarCropperProps) {
  const [crop, setCrop] = useState(centered);
  const [zoom, setZoom] = useState(minZoom);
  const [rotation, setRotation] = useState(0);
  const [area, setArea] = useState<Area | null>(null);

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
              setArea(croppedAreaPixels);
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            xstyle={styles.rotate}
            onClick={() => {
              setRotation((current) => (current + 90) % 360);
            }}
          >
            <Icons.Rotate />
          </Button>
        </div>
        <div {...stylex.props(styles.zoom)}>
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
        <Button
          type="button"
          variant="ghost"
          xstyle={styles.reset}
          onClick={() => {
            setCrop(centered);
            setZoom(minZoom);
            setRotation(0);
          }}
        >
          Reset
        </Button>
        <DialogClose
          render={
            <Button type="button" variant="ghost">
              Cancel
            </Button>
          }
        />
        <Button
          type="button"
          variant="primary"
          disabled={area === null || isSaving}
          onClick={() => {
            if (area !== null) {
              onSave({ area, rotation });
            }
          }}
        >
          Save
        </Button>
      </DialogFooter>
    </>
  );
}

const styles = stylex.create({
  stage: {
    borderRadius: $radius.md,
    overflow: "hidden",
    backgroundColor: $color.muted,
    position: "relative",
    height: 320,
  },
  zoom: {
    gap: $spacing[2],
    paddingBlock: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
  rotate: {
    borderRadius: $radius.full,
    insetBlockStart: $spacing[2],
    insetInlineEnd: $spacing[2],
    position: "absolute",
    zIndex: 1,
  },
  reset: {
    marginInlineEnd: "auto",
  },
});
