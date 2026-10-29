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

interface EditAvatarDialogProps {
  /** The picked image; the dialog is open while it is set. */
  imageUrl: string | null;
  title: string;
  shape: NonNullable<AvatarProps["shape"]>;
  onCancel: () => void;
  onSave: (area: Area) => Promise<void>;
}

/** Lets the user pan and zoom a picked image before it becomes the avatar. */
export function EditAvatarDialog({
  imageUrl,
  title,
  shape,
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
          <AvatarCropper imageUrl={imageUrl} shape={shape} onSave={onSave} />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface AvatarCropperProps {
  imageUrl: string;
  shape: NonNullable<AvatarProps["shape"]>;
  onSave: (area: Area) => Promise<void>;
}

function AvatarCropper({ imageUrl, shape, onSave }: AvatarCropperProps) {
  const [crop, setCrop] = useState(centered);
  const [zoom, setZoom] = useState(minZoom);
  const [area, setArea] = useState<Area | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const changeZoom = (next: number) => {
    setZoom(Math.min(maxZoom, Math.max(minZoom, next)));
  };

  const save = async (selectedArea: Area) => {
    setIsSaving(true);

    try {
      await onSave(selectedArea);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <DialogBody>
        <div {...stylex.props(styles.stage)}>
          <Cropper
            image={imageUrl}
            crop={crop}
            zoom={zoom}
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
        </div>
        <div {...stylex.props(styles.zoom)}>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Zoom out"
            onClick={() => {
              changeZoom(zoom - zoomStep);
            }}
          >
            <Icons.Minus />
          </Button>
          <Slider
            aria-label="Zoom"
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
            aria-label="Zoom in"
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
              void save(area);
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
  reset: {
    marginInlineEnd: "auto",
  },
});
