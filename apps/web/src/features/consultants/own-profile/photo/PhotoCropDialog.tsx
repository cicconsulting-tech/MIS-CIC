import { PHOTO_SIZE } from "@cic/contracts";
import { type PointerEvent, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Dialog, DialogActions } from "@/components/organisms/Dialog";
import { initialSquare, MAX_ZOOM, moveTo, type Square, zoomTo } from "./crop";
import { drawSquare } from "./photo-file";

type Props = {
  image: ImageBitmap;
  saving: boolean;
  problem: string | null;
  onSave: (square: Square) => void;
  onClose: () => void;
};

/** Mengatur potongan dengan menggeser gambarnya, atau dengan penggeser yang bisa dipakai keyboard. */
export function PhotoCropDialog({ image, saving, problem, onSave, onClose }: Props) {
  const [square, setSquare] = useState(() => initialSquare(image));
  const [zoom, setZoom] = useState(1);
  const canvas = useRef<HTMLCanvasElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; from: Square } | null>(null);

  useEffect(() => {
    for (const { current } of [canvas, preview]) if (current) drawSquare(current, image, square);
  }, [image, square]);

  const startDrag = (event: PointerEvent<HTMLCanvasElement>) => {
    if (saving) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, from: square };
  };
  const moveDrag = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return;
    const { x, y, from } = drag.current;
    const scale = from.side / event.currentTarget.clientWidth;
    setSquare(
      moveTo(image, {
        side: from.side,
        x: from.x - (event.clientX - x) * scale,
        y: from.y - (event.clientY - y) * scale,
      }),
    );
  };
  const endDrag = () => {
    drag.current = null;
  };

  const roomX = image.width - square.side;
  const roomY = image.height - square.side;
  return (
    <Dialog title="Atur foto profil" onClose={saving ? () => {} : onClose}>
      <div className="grid justify-items-center gap-4">
        <div className="relative w-full max-w-80 overflow-hidden rounded-card border border-line">
          <canvas
            ref={canvas}
            width={PHOTO_SIZE}
            height={PHOTO_SIZE}
            role="img"
            aria-label="Foto yang sedang diatur"
            className="block aspect-square w-full cursor-grab touch-none active:cursor-grabbing"
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          />
          {/* Lingkaran yang akan tampil sebagai foto. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_color-mix(in_srgb,var(--color-ink)_45%,transparent)] outline-2 outline-surface"
          />
        </div>
        <div className="grid w-full max-w-80 gap-2">
          <Slider
            label="Perbesar"
            value={zoom}
            max={MAX_ZOOM}
            min={1}
            disabled={saving}
            onChange={(next) => {
              setZoom(next);
              setSquare((current) => zoomTo(image, next, current));
            }}
          />
          <Slider
            label="Geser mendatar"
            value={roomX > 0 ? square.x / roomX : 0.5}
            disabled={saving || roomX <= 0}
            onChange={(next) =>
              setSquare((current) => moveTo(image, { ...current, x: next * roomX }))
            }
          />
          <Slider
            label="Geser tegak"
            value={roomY > 0 ? square.y / roomY : 0.5}
            disabled={saving || roomY <= 0}
            onChange={(next) =>
              setSquare((current) => moveTo(image, { ...current, y: next * roomY }))
            }
          />
        </div>
        <div className="flex w-full max-w-80 items-center gap-3">
          <canvas
            ref={preview}
            width={128}
            height={128}
            role="img"
            aria-label="Pratinjau foto profil"
            className="size-16 shrink-0 rounded-full"
          />
          <p className="text-sm text-ink-soft">
            Tampilannya nanti seperti ini. Geser gambarnya supaya wajah Anda berada di dalam
            lingkaran.
          </p>
        </div>
        {problem && (
          <p role="alert" className="w-full max-w-80 text-danger">
            {problem}
          </p>
        )}
        <p role="status" className="sr-only">
          {saving && "Mengunggah foto…"}
        </p>
      </div>
      <DialogActions onClose={saving ? () => {} : onClose}>
        <Button busy={saving} onClick={() => onSave(square)}>
          Simpan foto
        </Button>
      </DialogActions>
    </Dialog>
  );
}

type SliderProps = {
  label: string;
  value: number;
  min?: number;
  max?: number;
  disabled: boolean;
  onChange: (value: number) => void;
};

function Slider({ label, value, min = 0, max = 1, disabled, onChange }: SliderProps) {
  const id = useId();
  return (
    <div className="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-3">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={0.01}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        className="min-h-11 w-full cursor-pointer accent-brand disabled:cursor-not-allowed disabled:opacity-60 desktop:min-h-8"
      />
    </div>
  );
}
