import { Button } from "@/the-kit/components/ui/button";
import React from "react";
import { AppMode, type TemplateConfig } from "../../types";
import {
  Monitor,
  Image as ImageIcon,
  Grid3X3,
  Layout,
  Camera,
  PlusSquare,
  Layers,
  Film,
  Code2,
  CheckCircle2,
  type LucideIcon,
} from "lucide-react";
import SlicerTools from "../panels/left/SlicerTools";
import AnimationList from "../panels/left/AnimationList";
import NumberControl from "../common/NumberControl";
import { ColorControl } from "../toolcraft";
import { useProject } from "../../contexts/ProjectContext";

const SectionHeader = ({
  title,
  icon: Icon,
  colorClass = "text-muted-foreground",
  action,
}: {
  title: string;
  icon?: LucideIcon;
  colorClass?: string;
  action?: React.ReactNode;
}) => (
  <div className="flex h-10 shrink-0 select-none items-center justify-between border-b border-foreground/8 bg-surface-elevated/95 px-3">
    <div className="flex items-center gap-2">
      {Icon && <Icon size={14} className={colorClass} aria-hidden="true" />}
      <span className="text-xs font-semibold tracking-wide text-foreground">{title}</span>
    </div>
    {action}
  </div>
);

const EXPORT_VIEW_OPTIONS = [
  { id: "full", label: "Full sheet", icon: ImageIcon },
  { id: "grid_only", label: "Grid only", icon: Grid3X3 },
  { id: "numbered", label: "Numbered", icon: Layout },
] as const satisfies readonly {
  readonly id: TemplateConfig["viewType"];
  readonly label: string;
  readonly icon: LucideIcon;
}[];

const ViewTools: React.FC = () => {
  const { templateConfig, setTemplateConfig, setExportModal } = useProject();

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-surface-panel">
      <SectionHeader title="Export view" icon={Monitor} />

      <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-3">
        <div className="space-y-2">
          <h3 className="studio-section-label">Layout</h3>
          <div className="space-y-1.5">
            {EXPORT_VIEW_OPTIONS.map((opt) => (
              <Button variant="secondary"
                type="button"
                key={opt.id}
                aria-pressed={templateConfig.viewType === opt.id}
                onClick={() => setTemplateConfig({ ...templateConfig, viewType: opt.id })}
                className={`flex w-full items-center justify-between rounded-md border px-3 py-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal ${templateConfig.viewType === opt.id ? "border-signal/40 bg-signal/10 text-foreground shadow-sm" : "border-foreground/8 bg-background/20 text-muted-foreground hover:bg-foreground/5"}`}
              >
                <div className="flex items-center gap-2.5">
                  <opt.icon
                    size={14}
                    className={templateConfig.viewType === opt.id ? "text-foreground" : ""}
                    aria-hidden="true"
                  />
                  {opt.label}
                </div>
                {templateConfig.viewType === opt.id && (
                  <CheckCircle2 size={13} className="text-foreground" aria-hidden="true" />
                )}
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-2 border-t border-foreground/6 pt-3">
          <h3 className="studio-section-label">Style</h3>
          <div className="space-y-3 rounded-md border border-foreground/8 bg-background/20 p-3 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Background</span>
              <ColorControl
                className="w-32"
                name="Background color"
                showLabel={false}
                hex={templateConfig.backgroundColor}
                onValueChange={({ hex }) =>
                  setTemplateConfig({ ...templateConfig, backgroundColor: hex.toLowerCase() })
                }
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Grid</span>
              <ColorControl
                className="w-32"
                name="Grid color"
                showLabel={false}
                hex={templateConfig.gridColor}
                onValueChange={({ hex }) =>
                  setTemplateConfig({ ...templateConfig, gridColor: hex.toLowerCase() })
                }
              />
            </div>
            <NumberControl
              label="Line"
              value={templateConfig.gridWidth || 1}
              onChange={(v) => setTemplateConfig({ ...templateConfig, gridWidth: v })}
              min={1}
              max={10}
              labelClassName="w-16"
            />
          </div>
        </div>

        <div className="space-y-2 border-t border-foreground/6 pt-3">
          <h3 className="studio-section-label">Exports</h3>
          <div className="grid grid-cols-1 gap-1.5">
            <Button variant="secondary"
              type="button"
              onClick={() => setExportModal({ isOpen: true, type: "zip" })}
              className="flex w-full items-center gap-2.5 px-3 py-2.5 text-xs"
            >
              <Layers size={14} className="text-muted-foreground" aria-hidden="true" /> PNG sequence (.zip)
            </Button>
            <Button variant="secondary"
              type="button"
              onClick={() => setExportModal({ isOpen: true, type: "gif" })}
              className="flex w-full items-center gap-2.5 px-3 py-2.5 text-xs"
            >
              <Film size={14} className="text-muted-foreground" aria-hidden="true" /> Animation (.gif)
            </Button>
            <Button variant="secondary"
              type="button"
              onClick={() => setExportModal({ isOpen: true, type: "code" })}
              className="flex w-full items-center gap-2.5 px-3 py-2.5 text-xs"
            >
              <Code2 size={14} className="text-muted-foreground" aria-hidden="true" /> Animation data
            </Button>
          </div>
        </div>
      </div>

      <div className="border-t border-foreground/8 bg-secondary/40 p-3">
        <Button variant="default"
          type="button"
          data-studio-action="export-snapshot"
          onClick={() => setExportModal({ isOpen: true, type: "png" })}
          className="flex w-full items-center justify-center gap-2 py-2.5 text-xs"
        >
          <Camera size={15} aria-hidden="true" /> Snapshot PNG
        </Button>
      </div>
    </div>
  );
};

interface BuildToolsProps {
  readonly isSliceWorkspace: boolean;
  readonly irregularTools?: React.ReactNode;
}

const BuildTools: React.FC<BuildToolsProps> = ({ isSliceWorkspace, irregularTools }) => {
  const {
    builderCanvas,
    slicerImage,
    currentMode,
    handleSyncGrid,
    handleAutoSlice,
    isLoading,
    isMagicWandActive,
    setIsMagicWandActive,
    wandTolerance,
    setWandTolerance,
    activeGrid,
    handleSetGridConfig,
    frames,
    selectedIndex,
    handleDuplicateFrame,
    handleFrameToAsset,
  } = useProject();

  const hasWorkspace = !!builderCanvas || !!slicerImage;
  const selectedFrame = selectedIndex !== null ? frames[selectedIndex] : null;

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {!hasWorkspace ? (
            <div className="animate-fade-in p-3">
              <div className="space-y-2 rounded-md border border-foreground/8 bg-secondary/50 p-4 text-center">
                <PlusSquare size={22} className="mx-auto text-muted-foreground opacity-70" />
                <p className="text-xs font-medium text-muted-foreground">No source</p>
              </div>
            </div>
        ) : (
            <>
              <SlicerTools
                currentMode={currentMode}
                onSyncGridConfig={handleSyncGrid}
                onAutoSlice={handleAutoSlice}
                isLoading={isLoading}
                imageMeta={slicerImage}
                isMagicWandActive={isMagicWandActive}
                setIsMagicWandActive={setIsMagicWandActive}
                wandTolerance={wandTolerance}
                setWandTolerance={setWandTolerance}
                selectedFrame={selectedFrame}
                onDuplicateFrame={handleDuplicateFrame}
                onFrameToAsset={handleFrameToAsset}
                gridConfig={activeGrid}
                setGridConfig={handleSetGridConfig}
                showLegacyGridControls={!isSliceWorkspace}
                showLegacySliceControls={!isSliceWorkspace}
              />

              {isSliceWorkspace ? irregularTools : null}

            </>
        )}
      </div>
    </div>
  );
};

interface LeftSidebarProps {
  readonly isSliceWorkspace?: boolean;
  readonly irregularTools?: React.ReactNode;
}

const LeftSidebar: React.FC<LeftSidebarProps> = ({ isSliceWorkspace = false, irregularTools }) => {
  const {
    currentMode,
    animations,
    activeAnimationId,
    handleAddAnimation,
    setActiveAnimationId,
    handleDeleteAnimation,
    handleDuplicateAnimation,
  } = useProject();

  if (currentMode === AppMode.TEMPLATE) return <ViewTools />;

  if (currentMode === AppMode.ANIMATION)
    return (
      <aside className="h-full flex flex-col overflow-hidden surface-panel">
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="shrink-0">
            <SectionHeader title="Sequence" icon={Layout} />
            <AnimationList
              animations={animations}
              activeAnimationId={activeAnimationId}
              onAddAnimation={handleAddAnimation}
              onSelectAnimation={setActiveAnimationId}
              onDeleteAnimation={handleDeleteAnimation}
              onDuplicateAnimation={handleDuplicateAnimation}
            />
          </div>
        </div>
      </aside>
    );

  return (
    <aside className="h-full flex flex-col overflow-hidden surface-panel">
      <BuildTools isSliceWorkspace={isSliceWorkspace} irregularTools={irregularTools} />
    </aside>
  );
};

export default LeftSidebar;
