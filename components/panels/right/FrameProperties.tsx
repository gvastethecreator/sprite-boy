import { phrase } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import React from "react";
import { FrameData } from "../../../types";
import { Grid, Scissors, Copy } from "lucide-react";
import NumberControl from "../../common/NumberControl";
import { SectionHeader, Section } from "../../common/PanelComponents";

interface FramePropertiesProps {
  frame: FrameData;
  onUpdate: (id: number, data: Partial<FrameData>) => void;
  onCommit: (id: number, data: Partial<FrameData>) => void;
  onDuplicate?: (id: number) => void;
  onToAsset?: (id: number) => void;
}

const FrameProperties: React.FC<FramePropertiesProps> = ({
  frame,
  onUpdate,
  onCommit,
  onDuplicate,
  onToAsset,
}) => (
  <>
    <SectionHeader title={phrase("Frame")} icon={Grid} />
    <Section>
      <div className="grid grid-cols-2 gap-4">
        <NumberControl
          label="X"
          value={frame.x}
          onChange={(v) => onUpdate(frame.id, { x: v })}
          onAfterChange={(v) => onCommit(frame.id, { x: v })}
          min={0}
        />
        <NumberControl
          label="Y"
          value={frame.y}
          onChange={(v) => onUpdate(frame.id, { y: v })}
          onAfterChange={(v) => onCommit(frame.id, { y: v })}
          min={0}
        />
        <NumberControl
          label={phrase("W")}
          value={frame.w}
          onChange={(v) => onUpdate(frame.id, { w: v })}
          onAfterChange={(v) => onCommit(frame.id, { w: v })}
          min={1}
        />
        <NumberControl
          label={phrase("H")}
          value={frame.h}
          onChange={(v) => onUpdate(frame.id, { h: v })}
          onAfterChange={(v) => onCommit(frame.id, { h: v })}
          min={1}
        />
      </div>

      <div className="flex gap-2 pt-2">
        <Button variant="ghost"
          onClick={() => onDuplicate?.(frame.id)}
          className="flex-1 py-2 btn-3d text-xs flex items-center justify-center gap-1.5"
        >
          <Copy size={12} /> {phrase("Duplicate")}
        </Button>
        <Button variant="ghost"
          onClick={() => onToAsset?.(frame.id)}
          className="flex-1 py-2 text-xs flex items-center justify-center gap-1.5"
        >
          <Scissors size={12} /> {phrase("To Library")}
        </Button>
      </div>

      <div className="flex justify-between items-center bg-background/30 px-4 py-3 rounded-lg border border-foreground/5 mt-2 shadow-sm">
        <span className="text-xs text-muted-foreground font-bold uppercase tracking-wider">
          {phrase("Reference")}
        </span>
        <span className="text-lg font-mono text-signal-text drop-shadow-md">#{frame.id}</span>
      </div>
    </Section>
  </>
);

export default FrameProperties;
