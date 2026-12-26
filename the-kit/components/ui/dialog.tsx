import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  Overlay,
  OverlayTrigger,
  OverlayPortal,
  OverlayClose,
  OverlayBackdrop,
  OverlayContent,
  OverlayHeader,
  OverlayFooter,
  OverlayTitle,
  OverlayDescription,
} from "@/the-kit/components/ui/overlay";
import { cn } from "@/the-kit/lib/custom-ui-utils";

// The panel carries the theme's edge in the floating tone, so an installed dialog matches the stage
//. `OverlayContent` paints the surface (`surface-modal`).
const dialogContentVariants = cva("border border-(--floating-border)", {
  variants: {
    variant: {
      default: "",
      // A step above the page's dialogs: a lit top edge, a deeper drop under the overlay
      // shadow and, in dark, a lighter surface step; light keeps the white floating surface.
      elevated:
        "shadow-[var(--edge-highlight),var(--shadow-overlay),var(--shadow-elevated)] backdrop-blur-[max(var(--floating-blur),var(--backdrop-blur),var(--surface-blur))] dark:bg-[color-mix(in_oklab,color-mix(in_oklab,var(--popover)_max(calc(var(--surface-alpha)*var(--floating-opacity)*var(--backdrop-frost)),72%),transparent),var(--foreground)_6%)]",
      bare: "bg-background bg-none shadow-none backdrop-blur-none",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

/** `role="alertdialog"` asks for an explicit choice: outside presses do not close it. */
function Dialog({ ...props }: React.ComponentProps<typeof Overlay>) {
  return <Overlay {...props} />;
}

function DialogTrigger({ ...props }: React.ComponentProps<typeof OverlayTrigger>) {
  return <OverlayTrigger data-name="dialog-trigger" {...props} />;
}

/** Mounts markup of your own with the dialog, in `container`; see `OverlayPortal`. */
function DialogPortal(props: React.ComponentProps<typeof OverlayPortal>) {
  return <OverlayPortal {...props} />;
}

function DialogClose({ ...props }: React.ComponentProps<typeof OverlayClose>) {
  return <OverlayClose data-name="dialog-close" {...props} />;
}

function DialogOverlay({ ...props }: React.ComponentProps<typeof OverlayBackdrop>) {
  return <OverlayBackdrop data-name="dialog-overlay" {...props} />;
}

type DialogContentProps = Omit<React.ComponentProps<typeof OverlayContent>, "variant"> &
  VariantProps<typeof dialogContentVariants>;

function DialogContent({
  showCloseButton,
  variant = "default",
  className,
  ...props
}: DialogContentProps) {
  return (
    <OverlayContent
      showCloseButton={showCloseButton}
      data-name="dialog-content"
      data-variant={variant}
      className={
        typeof className === "function"
          ? (state) => cn(dialogContentVariants({ variant }), className(state))
          : cn(dialogContentVariants({ variant }), className)
      }
      {...props}
    />
  );
}

function DialogHeader(props: React.ComponentProps<typeof OverlayHeader>) {
  return <OverlayHeader data-slot="dialog-header" {...props} />;
}

function DialogFooter(props: React.ComponentProps<typeof OverlayFooter>) {
  return <OverlayFooter data-slot="dialog-footer" {...props} />;
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof OverlayTitle>) {
  return (
    <OverlayTitle
      data-name="dialog-title"
      className={
        typeof className === "function"
          ? (state) => cn("type-heading font-(weight:--app-heading-weight)", className(state))
          : cn("type-heading font-(weight:--app-heading-weight)", className)
      }
      {...props}
    />
  );
}

function DialogDescription(props: React.ComponentProps<typeof OverlayDescription>) {
  return <OverlayDescription data-name="dialog-description" {...props} />;
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
  dialogContentVariants,
};
