"use client";

import { useEffect, useId, useRef } from "react";

type ConfirmationModalProps = {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  pending?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ConfirmationModal({ open, title, message, confirmLabel, pending = false, onCancel, onConfirm }: ConfirmationModalProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog ref={dialog} aria-labelledby={id + "-title"} aria-describedby={id + "-message"}
      onCancel={(event) => { event.preventDefault(); if (!pending) onCancel(); }}
      className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-2xl border border-white/15 bg-surface p-6 text-inherit shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm">
      <div className="flex items-start justify-between gap-4">
        <h2 id={id + "-title"} className="text-xl font-bold">{title}</h2>
        <button type="button" aria-label="Close" disabled={pending} onClick={onCancel} className="text-2xl leading-none disabled:opacity-50">×</button>
      </div>
      <p id={id + "-message"} className="mt-3 text-sm text-muted">{message}</p>
      <div className="mt-6 flex justify-end gap-3">
        <button type="button" autoFocus disabled={pending} onClick={onCancel} className="rounded-lg bg-surface-2 px-4 py-2 font-bold disabled:opacity-50">Cancel</button>
        <button type="button" disabled={pending} onClick={onConfirm} className="rounded-lg bg-red-600 px-4 py-2 font-bold text-white disabled:opacity-50">{pending ? "Processing…" : confirmLabel}</button>
      </div>
    </dialog>
  );
}
