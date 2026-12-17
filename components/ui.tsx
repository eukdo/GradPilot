"use client";
import { Dialog } from "radix-ui";
import { X, ChevronRight } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
export { Button } from "./ui/button";
export function Modal({
  title,
  children,
  close,
  wide = false,
  tall = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
  tall?: boolean;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content
          aria-describedby={undefined}
          className={"modal" + (wide ? " wide" : "") + (tall ? " tall" : "")}
        >
          <div className="split modal-head">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close aria-label="닫기" className="icon-btn">
              <X />
            </Dialog.Close>
          </div>
          <div className="modal-body">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Head({
  title,
  action,
  children,
}: {
  title: string;
  action?: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="split section-head">
      <h2>{title}</h2>
      {children}
      {action && (
        <button className="more" onClick={action}>
          전체 보기 <ChevronRight size={15} />
        </button>
      )}
    </div>
  );
}
export function Bar({
  value,
  max,
  green = false,
}: {
  value: number;
  max: number;
  green?: boolean;
}) {
  return (
    <div className={"meter " + (green ? "green" : "")}>
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: Math.min(100, (value / (max || 1)) * 100) + "%" }}
        transition={{ duration: 0.22 }}
      />
    </div>
  );
}
export function Logo() {
  return (
    <span className="brand">
      <svg width="33" height="33" viewBox="0 0 36 36" aria-hidden>
        <path fill="var(--accent)" d="M1 13 34 2 23 35l-7-13 11-13-14 11z" />
        <path fill="#204ddc" d="m16 22-4 9 8-5z" />
      </svg>
      GradPilot
    </span>
  );
}
