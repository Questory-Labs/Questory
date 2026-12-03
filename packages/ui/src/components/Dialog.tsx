"use client";

import { useEffect, useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../cn";
import { Button } from "./Button";
import { HatchShadow } from "./HatchShadow";

export const dialogOverlayVariants = cva(
  "fixed inset-0 z-50 flex items-center justify-center p-4",
);

export const dialogContentVariants = cva("relative z-10 w-full", {
  variants: {
    size: {
      sm: "max-w-sm",
      md: "max-w-md",
      lg: "max-w-lg",
      xl: "max-w-xl",
    },
  },
  defaultVariants: {
    size: "md",
  },
});

export type DialogVariantProps = VariantProps<typeof dialogContentVariants>;
export type DialogSize = NonNullable<DialogVariantProps["size"]>;

export type DialogProps = DialogVariantProps & {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
};

export function Dialog({
  open,
  onClose,
  title,
  children,
  className,
  size,
}: DialogProps) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className={dialogOverlayVariants()}>
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <HatchShadow
        size="md"
        className={cn(dialogContentVariants({ size }), "q-in", className)}
        faceClassName="dialog-face"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="w-full"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-6 py-4">
            <h2
              id={titleId}
              className="font-display text-xl"
            >
              {title}
            </h2>
            <Button
              variant="secondary"
              size="sm"
              onClick={onClose}
              className="text-[var(--muted)]"
            >
              Esc
            </Button>
          </div>
          <div className="px-6 py-5">{children}</div>
        </div>
      </HatchShadow>
    </div>,
    document.body,
  );
}
