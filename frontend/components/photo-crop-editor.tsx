"use client";

import { useRef, useState } from "react";

type Box = { x: number; y: number; width: number; height: number };
const aspect = 4 / 5;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function PhotoCropEditor({ file, url, onCancel, onApply }: {
  file: File; url: string; onCancel: () => void; onApply: (file: File) => void;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [box, setBox] = useState<Box | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const drag = useRef<{ x: number; y: number; box: Box; mode: "move" | "resize"; corner: string } | null>(null);
  const viewWidth = size.width ? Math.min(620, 66 * 8, size.width) : 0;
  const scale = size.width ? Math.min(viewWidth / size.width, 520 / size.height) : 1;
  const width = size.width * scale;
  const height = size.height * scale;

  const begin = (event: React.PointerEvent<HTMLElement>, mode: "move" | "resize", corner = "") => {
    if (!box) return;
    event.stopPropagation();
    drag.current = { x: event.clientX, y: event.clientY, box, mode, corner };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const update = (event: React.PointerEvent<HTMLElement>) => {
    const start = drag.current;
    if (!start || !size.width) return;
    const dx = (event.clientX - start.x) / scale;
    const dy = (event.clientY - start.y) / scale;
    if (start.mode === "move") {
      setBox({ ...start.box, x: clamp(start.box.x + dx, 0, size.width - start.box.width), y: clamp(start.box.y + dy, 0, size.height - start.box.height) });
      return;
    }
    const left = start.corner.includes("left");
    const top = start.corner.includes("top");
    const anchorX = left ? start.box.x + start.box.width : start.box.x;
    const anchorY = top ? start.box.y + start.box.height : start.box.y;
    const horizontal = (left ? -dx : dx) + start.box.width;
    const vertical = (top ? -dy : dy) + start.box.height;
    const maxWidth = Math.min(left ? anchorX : size.width - anchorX, (top ? anchorY : size.height - anchorY) * aspect);
    const nextWidth = clamp(Math.max(horizontal, vertical * aspect), Math.min(80, maxWidth), maxWidth);
    const nextHeight = nextWidth / aspect;
    setBox({ x: left ? anchorX - nextWidth : anchorX, y: top ? anchorY - nextHeight : anchorY, width: nextWidth, height: nextHeight });
  };
  const save = async () => {
    if (!box) return;
    setBusy(true);
    setError("");
    try {
      const image = await createImageBitmap(file);
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 960;
        canvas.height = 1200;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Crop unavailable");
        context.drawImage(image, box.x, box.y, box.width, box.height, 0, 0, 960, 1200);
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Crop failed")), "image/webp", 0.88));
        onApply(new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.webp`, { type: "image/webp" }));
      } finally { image.close(); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Crop failed"); }
    finally { setBusy(false); }
  };

  return <div className="fixed inset-0 z-[210] grid place-items-center overflow-y-auto bg-black/85 p-4" role="dialog" aria-modal="true" aria-label="Crop photo">
    <div className="w-full max-w-3xl rounded-2xl border border-white/15 bg-surface p-5 text-paper shadow-2xl">
      <h3 className="text-xl font-bold">Crop photo</h3>
      <p className="mt-1 text-sm text-muted">Move the purple frame or drag its corners. Output stays portrait (4:5).</p>
      <div className="mt-4 grid min-h-64 place-items-center overflow-auto rounded-xl bg-[#e9e9ef] p-4">
        {/* The selection uses source-image pixels, so the saved crop matches this frame exactly. */}
        <div className="relative select-none" style={{ width: width || undefined, height: height || undefined }}>
          <img src={url} alt="Photo to crop" draggable={false} className="block max-h-[520px] max-w-full" style={{ width: width || undefined, height: height || undefined }}
            onLoad={(event) => {
              const image = event.currentTarget;
              const next = { width: image.naturalWidth, height: image.naturalHeight };
              setSize(next);
              const cropWidth = Math.min(next.width, next.height * aspect);
              const cropHeight = cropWidth / aspect;
              setBox({ x: (next.width - cropWidth) / 2, y: (next.height - cropHeight) / 2, width: cropWidth, height: cropHeight });
            }} />
          {box && <div className="absolute cursor-move touch-none border-2 border-violet-600 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" style={{ left: box.x * scale, top: box.y * scale, width: box.width * scale, height: box.height * scale }}
            onPointerDown={(event) => begin(event, "move")} onPointerMove={update} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
            {["left top", "right top", "left bottom", "right bottom"].map((corner) => <span key={corner} className={`absolute size-4 cursor-nwse-resize rounded-full border border-violet-600 bg-white ${corner.includes("left") ? "-left-2" : "-right-2"} ${corner.includes("top") ? "-top-2" : "-bottom-2"}`}
              onPointerDown={(event) => begin(event, "resize", corner)} onPointerMove={update} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />)}
          </div>}
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg border border-white/20 px-5 py-2">Cancel</button>
        <button type="button" onClick={save} disabled={!box || busy} className="rust-button px-5 disabled:opacity-50">{busy ? "Cropping…" : "Apply crop"}</button>
      </div>
    </div>
  </div>;
}
