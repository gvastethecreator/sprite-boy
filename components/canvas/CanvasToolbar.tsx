import { phrase, ui } from '@/locale/translate';
import { ChoiceField } from "@/components/common/ChoiceField";
import React from "react";
import { Maximize2 } from "lucide-react";
import { ImageMeta, BuilderCanvasSize } from "../../types";

export const ASPECT_RATIOS = [
  { label: "Standard", items: ["1:1", "4:3", "3:2", "21:9", "16:9"] },
  { label: "Portrait", items: ["3:4", "4:5", "2:3", "9:16"] },
  { label: "Legacy", items: ["5:4"] },
];

interface CanvasToolbarProps {
  imageMeta?: ImageMeta | null;
  builderCanvas?: BuilderCanvasSize | null;
  currentAspectRatio?: string;
  onSetAspectRatio?: (ratio: string) => void;
}

const CanvasToolbar: React.FC<CanvasToolbarProps> = ({
  imageMeta,
  builderCanvas,
  currentAspectRatio,
  onSetAspectRatio,
}) => {
  // Only show ratio selector if we have a blank canvas and NO image
  const showRatioSelector = !!builderCanvas && !imageMeta;

  if (!showRatioSelector) return null;

  return (
    <div className="h-10 bg-surface-panel border-b border-foreground/10 flex items-center justify-end px-3 select-none z-40 shrink-0">
      <div className="flex items-center gap-2 px-2 py-1 bg-background/40 rounded border border-foreground/5 h-7">
        <div className="text-signal-text">
          <Maximize2 size={12} />
        </div>
        <ChoiceField
          value={currentAspectRatio || ""}
          onValueChange={(nextValue) => onSetAspectRatio?.(nextValue)}

        >
          <option value="" disabled className="bg-surface-panel">
            {phrase("Ratio")}
          </option>
          {ASPECT_RATIOS.map((group) => (
            <optgroup
              key={group.label}
              label={ui(group.label)}
              className="bg-surface-panel text-muted-foreground text-xs"
            >
              {group.items.map((ratio) => (
                <option key={ratio} value={ratio} className="bg-surface-panel text-foreground">
                  {ratio}
                </option>
              ))}
            </optgroup>
          ))}
        </ChoiceField>
      </div>
    </div>
  );
};

export default CanvasToolbar;
