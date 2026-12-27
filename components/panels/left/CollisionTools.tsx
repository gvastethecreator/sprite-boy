import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import React from "react";
import { FrameData } from "../../../types";
import { Target, Plus, ClipboardCopy, ClipboardPaste, MousePointer2 } from "lucide-react";

interface CollisionToolsProps {
  selectedFrame?: FrameData | null;
  onAddHitbox?: (frameId: number) => void;
  onCopyHitboxes?: (frameId: number) => void;
  onPasteHitboxes?: (frameId: number) => void;
  onFlipHitboxes?: (frameId: number) => void;
}

const SectionHeader = ({
  title,
  icon: Icon,
  colorClass = "text-signal-text",
  action,
}: {
  title: string;
  icon?: any;
  colorClass?: string;
  action?: React.ReactNode;
}) => (
  <div className="h-9 bg-surface-elevated/50 flex items-center justify-between px-3 shrink-0 select-none border-b border-border/30">
    <div className="flex items-center gap-2">
      {Icon && <Icon size={14} className={colorClass} />}
      <span className="text-xs font-semibold text-foreground">{ui(title)}</span>
    </div>
    {ui(action)}
  </div>
);

const CollisionTools: React.FC<CollisionToolsProps> = (props) => (
  <aside className="h-full flex flex-col bg-surface-panel">
    <SectionHeader title={phrase("Collision")} icon={Target} />
    <div className="p-3 space-y-3">
      {props.selectedFrame ? (
        <>
          <div className="p-3 rounded bg-secondary/30 border border-border/50 text-center">
            <div className="text-xs font-bold text-foreground mb-1">
              {phrase("Frame #")}{props.selectedFrame.id}
            </div>
            <div className="text-xs text-muted-foreground">{phrase("Edit Hitboxes")}</div>
          </div>
          <Button variant="default"
            onClick={() => props.onAddHitbox?.(props.selectedFrame!.id)}
            className="w-full py-2 text-xs btn-tactile flex items-center justify-center gap-2"
          >
            <Plus size={14} /> {phrase("Add Hitbox")}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary"
              onClick={() => props.onCopyHitboxes?.(props.selectedFrame!.id)}
              className="py-1.5 text-xs btn-tactile flex items-center justify-center gap-1"
            >
              <ClipboardCopy size={12} /> {phrase("Copy")}
            </Button>
            <Button variant="secondary"
              onClick={() => props.onPasteHitboxes?.(props.selectedFrame!.id)}
              className="py-1.5 text-xs btn-tactile flex items-center justify-center gap-1"
            >
              <ClipboardPaste size={12} /> {phrase("Paste")}
            </Button>
          </div>
          <Button variant="secondary"
            onClick={() => props.onFlipHitboxes?.(props.selectedFrame!.id)}
            className="w-full py-1.5 text-xs btn-tactile"
          >
            {phrase("Flip Horizontal")}
          </Button>
        </>
      ) : (
        <div className="text-center py-10 text-muted-foreground opacity-50 flex flex-col items-center">
          <MousePointer2 size={32} className="mb-2" />
          <p className="text-xs">{phrase("Select a frame")}</p>
        </div>
      )}
    </div>
  </aside>
);

export default CollisionTools;
