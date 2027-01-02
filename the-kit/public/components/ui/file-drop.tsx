"use client";
import "./file-drop.css";
import * as React from "react";
import { Upload } from "lucide-react";
import { useLatest } from "@/the-kit/public/hooks/use-latest";

export interface RejectedFile {
  file: File;
  reason: "type" | "size" | "count";
}
export interface FileDropOptions {
  /** Like the one of an input: "image/*,.svg". Dropped files have to match it too. */
  accept?: string;
  multiple?: boolean;
  /** In bytes. */
  maxSize?: number;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
  onReject?: (files: RejectedFile[]) => void;
}

function matches(file: File, accept?: string) {
  if (!accept) return true;
  return accept
    .toLowerCase()
    .split(",")
    .map((part) => part.trim())
    .some((part) =>
      part.startsWith(".")
        ? file.name.toLowerCase().endsWith(part)
        : part.endsWith("/*")
          ? file.type.startsWith(part.slice(0, -1))
          : file.type === part,
    );
}

function sort(
  files: Iterable<File>,
  { accept, multiple, maxSize, disabled, onFiles, onReject }: FileDropOptions,
) {
  if (disabled) return;
  const taken: File[] = [];
  const rejected: RejectedFile[] = [];
  for (const file of files) {
    const reason = !matches(file, accept)
      ? "type"
      : maxSize !== undefined && file.size > maxSize
        ? "size"
        : !multiple && taken.length > 0
          ? "count"
          : null;
    if (reason) rejected.push({ file, reason });
    else taken.push(file);
  }
  if (rejected.length) onReject?.(rejected);
  if (taken.length) onFiles(taken);
}

const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
const isWriting = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.closest("input:not([type='file']):not([type='range']), textarea, select") !== null);

/** Files dropped anywhere on the page, or pasted. Tells whether some are over it. */
export function usePageDrop(options: FileDropOptions) {
  const latest = useLatest(options);
  const [over, setOver] = React.useState(false);
  const { disabled } = options;
  React.useEffect(() => {
    if (disabled) return;
    // One enters each element it goes through, and leaves it.
    let depth = 0;
    const count = (next: number) => {
      depth = Math.max(0, next);
      setOver(depth > 0);
    };
    const listeners = new AbortController();
    const listen = <Name extends keyof WindowEventMap>(
      name: Name,
      handler: (event: WindowEventMap[Name]) => void,
    ) => window.addEventListener(name, handler, { signal: listeners.signal });
    listen("dragenter", (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      count(depth + 1);
    });
    listen("dragover", (event) => {
      if (hasFiles(event)) event.preventDefault();
    });
    listen("dragleave", (event) => {
      if (hasFiles(event)) count(depth - 1);
    });
    listen("drop", (event) => {
      if (!hasFiles(event)) return;
      count(0);
      // A FileDrop of its own already took them.
      if (event.defaultPrevented) return;
      event.preventDefault();
      sort(event.dataTransfer?.files ?? [], latest.current);
    });
    listen("paste", (event) => {
      if (isWriting(event.target) || !event.clipboardData?.files.length) return;
      event.preventDefault();
      sort(event.clipboardData.files, latest.current);
    });
    return () => {
      listeners.abort();
      setOver(false);
    };
  }, [disabled, latest]);
  return over;
}

export type FileDropProps = FileDropOptions &
  Omit<React.ComponentProps<"label">, "htmlFor"> & {
    hint?: React.ReactNode;
    /** Shows that files are over it. The page takes them: see usePageDrop. */
    over?: boolean;
    icon?: React.ReactNode;
  };

/** A place to choose files, or to drop them. With `over` the whole page is the target and this only shows it. */
export function FileDrop({
  accept,
  multiple,
  maxSize,
  disabled,
  onFiles,
  onReject,
  children = "Drop a file or choose one",
  hint,
  icon = <Upload aria-hidden="true" />,
  over: pageOver,
  className,
  ...props
}: FileDropProps) {
  const options = { accept, multiple, maxSize, disabled, onFiles, onReject };
  const [depth, setDepth] = React.useState(0);
  const local = pageOver === undefined && !disabled;
  const target: React.DOMAttributes<HTMLLabelElement> = local
    ? {
        onDragEnter: (event) => {
          if (!hasFiles(event.nativeEvent)) return;
          event.preventDefault();
          setDepth((now) => now + 1);
        },
        onDragOver: (event) => {
          if (hasFiles(event.nativeEvent)) event.preventDefault();
        },
        onDragLeave: () => setDepth((now) => Math.max(0, now - 1)),
        onDrop: (event) => {
          if (!hasFiles(event.nativeEvent)) return;
          event.preventDefault();
          setDepth(0);
          sort(event.dataTransfer.files, options);
        },
      }
    : {};
  return (
    <label
      {...props}
      {...target}
      data-slot="file-drop"
      data-over={pageOver || depth > 0 || undefined}
      data-disabled={disabled || undefined}
      className={className}
    >
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          const files = [...(event.currentTarget.files ?? [])];
          // So that the same file can be chosen again.
          event.currentTarget.value = "";
          sort(files, options);
        }}
      />
      {icon && <span data-slot="file-drop-icon">{icon}</span>}
      <span data-slot="file-drop-label">{children}</span>
      {hint !== null && hint !== undefined && <span data-slot="file-drop-hint">{hint}</span>}
    </label>
  );
}
