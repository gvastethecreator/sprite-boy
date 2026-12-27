import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import React, { useState } from "react";
import { AppMode, GridConfig, FrameData } from "../../../types";
import {
  Grid3X3,
  Scissors,
  Wand2,
  Sparkles,
  ChevronRight,
  ChevronDown,
  Monitor,
} from "lucide-react";
import NumberControl from "../../common/NumberControl";

interface SlicerToolsProps {
  currentMode: AppMode;
  onSyncGridConfig?: () => void;
  onAutoSlice?: () => void;
  isLoading?: boolean;
  imageMeta?: any;
  isMagicWandActive?: boolean;
  setIsMagicWandActive?: (active: boolean) => void;
  wandTolerance?: number;
  setWandTolerance?: (tol: number) => void;
  selectedFrame?: FrameData | null;
  onDuplicateFrame?: (id: number) => void;
  onFrameToAsset?: (id: number) => void;
  gridConfig?: GridConfig;
  setGridConfig?: (config: GridConfig) => void;
  /** Legacy project-grid editor. Slice owns its replacement in SliceGridInspector. */
  showLegacyGridControls?: boolean;
  /** Legacy auto-detect/magic-wand controls. Slice owns canonical irregular tools. */
  showLegacySliceControls?: boolean;
}

const SectionHeader = ({
  title,
  icon: Icon,
  colorClass = "text-muted-foreground",
  action,
}: {
  title: string;
  icon?: any;
  colorClass?: string;
  action?: React.ReactNode;
}) => (
  <div className="flex h-10 shrink-0 select-none items-center justify-between border-b border-foreground/8 bg-surface-elevated/95 px-3">
    <div className="flex items-center gap-2">
      {Icon && <Icon size={14} className={colorClass} />}
      <span className="text-xs font-semibold tracking-wide text-foreground">{ui(title)}</span>
    </div>
    {ui(action)}
  </div>
);

const SlicerTools: React.FC<SlicerToolsProps> = (props) => {
  const [isGridOpen, setIsGridOpen] = useState(true);
  const hasImageOrCanvas = !!props.imageMeta;
  const isBuilder = props.currentMode === AppMode.BUILDER;

  return (
    <div className="shrink-0 flex flex-col border-b border-foreground/5 bg-surface-panel">
      <SectionHeader
        title={ui(isBuilder ? "Canvas" : "Slice")}
        icon={isBuilder ? Monitor : Scissors}
      />

      <div className="space-y-4 p-3">
        {!isBuilder && props.showLegacySliceControls !== false && (
          <div className="space-y-2.5">
            <Button variant="default"
              onClick={props.onAutoSlice}
              disabled={props.isLoading || !hasImageOrCanvas}
              className=" flex w-full items-center justify-center gap-2 py-2.5 text-xs disabled:opacity-50 disabled:grayscale"
            >
              <Wand2 size={14} className={props.isLoading ? "animate-spin" : ""} />
              {ui(props.isLoading ? "Analyzing…" : "Auto-detect")}
            </Button>

            <div
              className={`border rounded-xl transition-all duration-300 overflow-hidden shadow-sm ${props.isMagicWandActive ? "border-signal bg-signal/10" : "border-foreground/5 bg-background/20"}`}
            >
              <Button variant="ghost"
                onClick={() => props.setIsMagicWandActive?.(!props.isMagicWandActive)}
                className="w-full py-3 px-3 flex items-center justify-between text-xs font-medium"
              >
                <div className="flex items-center gap-2">
                  <Sparkles
                    size={14}
                    className={
                      props.isMagicWandActive ? "text-signal-text drop-shadow-md" : "text-muted-foreground"
                    }
                  />
                  {phrase("Magic Wand")}
                </div>
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${props.isMagicWandActive ? "bg-signal border-signal" : "border-foreground/20 bg-background/40"}`}
                >
                  {props.isMagicWandActive && <div className="w-1.5 h-1.5 bg-foreground rounded-full" />}
                </div>
              </Button>
              {props.isMagicWandActive && props.setWandTolerance && (
                <div className="px-3 pb-3 pt-1 animate-fade-in border-t border-foreground/5 bg-background/20">
                  <NumberControl
                    label={phrase("Tolerance")}
                    value={props.wandTolerance || 30}
                    onChange={props.setWandTolerance}
                    min={1}
                    max={100}
                    slider
                    labelClassName="w-16 text-xs"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {props.gridConfig && props.showLegacyGridControls !== false && (
          <div className="border border-foreground/5 rounded-xl bg-background/20 overflow-hidden shadow-sm animate-slide-up">
            <Button variant="ghost"
              onClick={() => setIsGridOpen(!isGridOpen)}
              className="w-full flex items-center justify-between p-3"
            >
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                <Grid3X3 size={12} /> {phrase("Grid Layout")}
              </span>
              {isGridOpen ? (
                <ChevronDown size={14} className="text-muted-foreground" />
              ) : (
                <ChevronRight size={14} className="text-muted-foreground" />
              )}
            </Button>
            {isGridOpen && (
              <div className="p-4 space-y-6 animate-scale-in bg-background/20 shadow-sm">
                <div className="grid grid-cols-2 gap-x-3 gap-y-6">
                  <NumberControl
                    label={phrase("Rows")}
                    value={props.gridConfig.rows}
                    onChange={(v) =>
                      props.setGridConfig?.({ ...props.gridConfig!, rows: Math.max(1, v) })
                    }
                    min={1}
                    max={64}
                    slider
                    labelClassName="w-10 text-xs"
                  />
                  <NumberControl
                    label={phrase("Cols")}
                    value={props.gridConfig.cols}
                    onChange={(v) =>
                      props.setGridConfig?.({ ...props.gridConfig!, cols: Math.max(1, v) })
                    }
                    min={1}
                    max={64}
                    slider
                    labelClassName="w-10 text-xs"
                  />
                </div>

                <div className="space-y-6 pt-4 border-t border-foreground/5">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-6">
                    <NumberControl
                      label={phrase("Margin X")}
                      value={props.gridConfig.marginX}
                      onChange={(v) => props.setGridConfig?.({ ...props.gridConfig!, marginX: v })}
                      min={0}
                      max={200}
                      slider
                      labelClassName="w-14 text-xs"
                    />
                    <NumberControl
                      label={phrase("Margin Y")}
                      value={props.gridConfig.marginY}
                      onChange={(v) => props.setGridConfig?.({ ...props.gridConfig!, marginY: v })}
                      min={0}
                      max={200}
                      slider
                      labelClassName="w-14 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-6">
                    <NumberControl
                      label={phrase("Cell Gap X")}
                      value={props.gridConfig.paddingX}
                      onChange={(v) => props.setGridConfig?.({ ...props.gridConfig!, paddingX: v })}
                      min={0}
                      max={100}
                      slider
                      labelClassName="w-14 text-xs"
                    />
                    <NumberControl
                      label={phrase("Cell Gap Y")}
                      value={props.gridConfig.paddingY}
                      onChange={(v) => props.setGridConfig?.({ ...props.gridConfig!, paddingY: v })}
                      min={0}
                      max={100}
                      slider
                      labelClassName="w-14 text-xs"
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <Button variant="secondary"
                    onClick={props.onSyncGridConfig}
                    className="w-full py-2 text-xs"
                  >
                    {phrase("Sync Grids")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default SlicerTools;
