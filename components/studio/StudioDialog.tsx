import { ui } from '@/locale/translate';
import { Dialog, DialogOverlay, DialogContent } from "@/the-kit/components/ui/dialog";
import { useReducedMotionPreference } from "@/the-kit/lib/animation";
import type { HTMLAttributes, KeyboardEvent, ReactNode, RefObject } from "react";
export interface StudioDialogProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "onKeyDown" | "onClick"> {
  /** Whether the dialog is mounted and interactive. */
  readonly isOpen: boolean;
  /** Called by Escape, backdrop, or consumer-provided close controls. */
  readonly onClose: () => void;
  readonly children?: ReactNode;
  /** ID of the heading/control that names the dialog. */
  readonly labelledBy?: string;
  /** Explicit accessible name used when no labelledBy target is available. */
  readonly ariaLabel?: string;
  /** Element to receive focus when the dialog opens. */
  readonly initialFocusRef?: RefObject<HTMLElement | null>;
  /** Optional explicit trigger to restore focus to on close. */
  readonly restoreFocusRef?: RefObject<HTMLElement | null>;
  /** Restore focus to the trigger after close. Defaults to true. */
  readonly restoreFocus?: boolean;
  /** Close when Escape is pressed. Defaults to true. */
  readonly closeOnEscape?: boolean;
  /** Close when the backdrop itself is clicked. Defaults to true. */
  readonly closeOnBackdrop?: boolean;
  /** Classes applied to the dialog panel (the backdrop is not affected). */
  readonly panelClassName?: string;
  /** Optional classes applied to the full-screen backdrop. */
  readonly backdropClassName?: string;
  /** Called after the primitive handles keyboard focus/close behavior. */
  readonly onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
  /** Called when the backdrop is clicked, after close handling. */
  readonly onBackdropClick?: (event: React.MouseEvent<HTMLDivElement>) => void;
}

export function StudioDialog({ isOpen, ...props }: StudioDialogProps) {
  return isOpen ? <OpenDialog {...props} /> : null;
}

function OpenDialog({
  onClose,
  children,
  labelledBy,
  ariaLabel,
  initialFocusRef,
  restoreFocusRef,
  restoreFocus = true,
  closeOnEscape = true,
  closeOnBackdrop = true,
  panelClassName = "",
  backdropClassName = "",
  onKeyDown,
  onBackdropClick,
  className,
  id,
  ...dialogAttributes
}: Omit<StudioDialogProps, "isOpen">) {
  const reduced = useReducedMotionPreference();
  return (
    <Dialog open dismissible={closeOnEscape} closeOnOutsidePress={false}
      onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogOverlay className={backdropClassName} data-studio-dialog-backdrop="true"
        data-reduced-motion={reduced}
        onClick={(event) => {
          onBackdropClick?.(event);
          if (closeOnBackdrop && !event.defaultPrevented && event.target === event.currentTarget) onClose();
        }} />
      <DialogContent {...dialogAttributes} id={id} backdrop={false} showCloseButton={false}
        initialFocus={initialFocusRef ? () => initialFocusRef.current : "auto"}
        finalFocus={!restoreFocus ? "none" : restoreFocusRef ? () => restoreFocusRef.current : undefined}
        aria-modal="true" aria-labelledby={labelledBy}
        aria-label={ui(ariaLabel ?? (labelledBy ? undefined : "Studio dialog"))}
        className={["w-full max-w-lg min-w-0 gap-0 [--surface-space:0px]", className, panelClassName].filter(Boolean).join(" ")}
        data-studio-dialog="true" data-reduced-motion={reduced} onKeyDown={onKeyDown}
        onClick={(event) => event.stopPropagation()}>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export default StudioDialog;
