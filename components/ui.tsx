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
        <rect width="36" height="36" rx="9" fill="#121521" />
        <g fill="#3d6af0">
          <rect x="4.0" y="19.0" width="2.4" height="9.0" rx="1.2" />
          <rect x="7.4" y="17.4" width="2.4" height="10.6" rx="1.2" />
          <rect x="10.8" y="15.8" width="2.4" height="12.2" rx="1.2" />
          <rect x="14.2" y="14.2" width="2.4" height="13.8" rx="1.2" />
          <rect x="17.6" y="12.6" width="2.4" height="15.4" rx="1.2" />
          <rect x="21.0" y="11.0" width="2.4" height="17.0" rx="1.2" />
          <rect x="24.4" y="9.4" width="2.4" height="18.6" rx="1.2" />
        </g>
        <rect x="28" y="6" width="4" height="22" rx="2" fill="#ffc83d" />
      </svg>
      막학기
    </span>
  );
}
