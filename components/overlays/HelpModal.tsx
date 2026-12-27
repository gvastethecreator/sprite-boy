import { phrase, ui } from '@/locale/translate';
import { Kbd } from "@/the-kit/components/ui/kbd";
import { Button } from "@/the-kit/components/ui/button";
import kitLicense from "@/the-kit/LICENSE.md?raw";
import kitNotices from "@/the-kit/THIRD_PARTY_NOTICES.md?raw";
import React from "react";
import { X, Keyboard, Command } from "lucide-react";
import { STUDIO_COMMANDS } from "../../core/studio";
import { StudioDialog } from "../studio/StudioDialog";
import { studioShortcutTokens } from "../studio/shortcutPresentation";

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ShortcutRow = ({ keys, desc }: { keys: readonly string[]; desc: string }) => (
  <div className="flex items-center justify-between gap-3 border-b border-border/50 py-2 last:border-0">
    <span className="min-w-0 text-sm leading-5 text-foreground">{ui(desc)}</span>
    <div className="flex max-w-[64%] shrink-0 flex-nowrap justify-end gap-1">
      {keys.map((k, i) => (
        <Kbd
          key={i}

        >
          {k}
        </Kbd>
      ))}
    </div>
  </div>
);

const STUDIO_SHORTCUT_ROWS = Object.freeze(STUDIO_COMMANDS.flatMap((command) =>
  command.shortcuts.map((shortcut, index) => Object.freeze({
    id: `${command.id}-${index}`,
    keys: studioShortcutTokens(shortcut),
    description: index === 0 ? command.label : `${command.label} (alternate)`,
  })),
));

const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose }) => {
  return (
    <StudioDialog
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="studio-help-title"
      backdropClassName="items-center pt-4"
      panelClassName="max-w-md border-border"
    >
        <div className="flex items-center justify-between gap-3 border-b border-border bg-surface-elevated px-4 py-3 sm:px-6 sm:py-4">
          <h2 id="studio-help-title" className="flex min-w-0 items-center gap-2 text-base font-semibold text-foreground sm:text-lg">
            <Keyboard size={20} className="shrink-0 text-signal-text" aria-hidden="true" />
            <span className="truncate">{phrase("Keyboard Shortcuts")}</span>
          </h2>
          <Button variant="ghost"
            type="button"
            aria-label={phrase("Close keyboard shortcuts")}
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center"
          >
            <X size={20} aria-hidden="true" />
          </Button>
        </div>

        <div className="custom-scrollbar max-h-[70vh] overflow-y-auto bg-background p-4 sm:p-6">
          <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
            <Command size={12} aria-hidden="true" /> {phrase("Studio commands")}
          </h3>
          <div className="mb-6 space-y-1">
            {STUDIO_SHORTCUT_ROWS.map((row) => (
              <ShortcutRow key={row.id} keys={row.keys} desc={ui(row.description)} />
            ))}
          </div>

          <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
            <Command size={12} aria-hidden="true" /> {phrase("Canvas & Navigation")}
          </h3>
          <div className="mb-6 space-y-1">
            <ShortcutRow keys={["Space + Drag"]} desc={phrase("Pan View")} />
            <ShortcutRow keys={["Wheel"]} desc={phrase("Scroll Vertical")} />
            <ShortcutRow keys={["Ctrl/Cmd", "Wheel"]} desc={phrase("Zoom In / Out")} />
          </div>

          <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
            <Command size={12} aria-hidden="true" /> {phrase("Editing")}
          </h3>
          <div className="mb-6 space-y-1">
            <ShortcutRow keys={["Delete"]} desc={phrase("Delete Selection")} />
            <ShortcutRow keys={["Arrows"]} desc={phrase("Nudge Selection (1px)")} />
            <ShortcutRow keys={["Shift", "Arrows"]} desc={phrase("Nudge Selection (10px)")} />
          </div>

          <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
            <Command size={12} aria-hidden="true" /> {phrase("Animation")}
          </h3>
          <div className="mb-6 space-y-1">
            <ShortcutRow keys={["Space"]} desc={phrase("Play / Pause")} />
            <ShortcutRow keys={["V", "P", "E"]} desc={phrase("Move, pencil, erase")} />
            <ShortcutRow keys={["G", "O"]} desc={phrase("Guides, onion skin")} />
            <ShortcutRow keys={["Ctrl", "A"]} desc={phrase("Select all frames")} />
            <ShortcutRow keys={["Ctrl", "D"]} desc={phrase("Duplicate frames")} />
            <ShortcutRow keys={["Ctrl", "C / V"]} desc={phrase("Copy / paste frames or collision boxes")} />
            <ShortcutRow keys={["←", "→"]} desc={phrase("Prev / Next Frame")} />
          </div>

          <details className="mt-4 text-ui">
            <summary>{phrase("Built with the-kit by GVASTE")}</summary>
            <a href="https://github.com/gvastethecreator/the-kit" className="underline">the-kit</a>
            <pre className="mt-2 whitespace-pre-wrap text-xs">{kitLicense + "\n" + kitNotices}</pre>
          </details>
        </div>

        <div className="flex justify-center border-t border-border bg-surface-panel px-4 py-3 text-xs text-muted-foreground">
          {phrase("Press")} <Kbd >Esc</Kbd> {phrase("to close")}
        </div>
    </StudioDialog>
  );
};

export default HelpModal;
