import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import { AlertTriangle } from "lucide-react";
import { useRef, type RefObject } from "react";

import { StudioDialog } from "../../../components/studio/StudioDialog";

export interface SliceSourceResetDialogProps {
  readonly isOpen: boolean;
  readonly sourceName?: string | null;
  readonly restoreFocusRef?: RefObject<HTMLElement | null>;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

export function SliceSourceResetDialog({
  isOpen,
  sourceName,
  restoreFocusRef,
  onCancel,
  onConfirm,
}: SliceSourceResetDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <StudioDialog
      isOpen={isOpen}
      onClose={onCancel}
      labelledBy="slice-source-reset-title"
      initialFocusRef={cancelRef}
      restoreFocusRef={restoreFocusRef}
      panelClassName="max-w-md"
    >
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-warning/25 bg-warning/10 text-warning-text">
          <AlertTriangle size={22} aria-hidden="true" />
        </div>
        <h2 id="slice-source-reset-title" className="text-lg font-bold text-foreground">
          {phrase("Reset the Slice source?")}
        </h2>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          {phrase("Clears")} {ui(sourceName ? `“${sourceName}”` : "the source")} {phrase("and derived frames. Preferences and the asset library stay intact.")}
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="secondary"
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="min-h-11 px-4 py-2 text-xs"
          >
            {phrase("Keep source")}
          </Button>
          <Button variant="ghost"
            type="button"
            onClick={onConfirm}
            className="min-h-11 px-4 py-2 text-xs text-warning-text"
          >
            {phrase("Reset source")}
          </Button>
        </div>
      </div>
    </StudioDialog>
  );
}

export default SliceSourceResetDialog;
