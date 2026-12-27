import { phrase, ui } from '@/locale/translate';
import { ChoiceField } from "@/components/common/ChoiceField";
import { Button } from "@/the-kit/components/ui/button";
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Monitor,
  Plus,
  Layers,
  LayoutGrid,
  Maximize2,
  Box,
  RotateCw,
  RotateCcw,
  Ghost,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignStartVertical,
  AlignEndVertical,
  AlignCenterVertical,
  Target,
  Shield,
  Zap,
  FlipHorizontal,
  FlipVertical,
  GripHorizontal,
} from "lucide-react";
import {
  AppMode,
  SlotData,
  SlotAlignment,
} from "../../types";
import NumberControl from "../common/NumberControl";
import FrameProperties from "../panels/right/FrameProperties";
import AnimationProperties from "../panels/right/AnimationProperties";
import FrameList from "../panels/right/FrameList";
import AssetLibrary from "../panels/left/AssetLibrary";
import { SectionHeader } from "../common/PanelComponents";
import { ASPECT_RATIOS } from "../canvas/CanvasToolbar";
import { RATIO_PRESETS, DEFAULT_SLOT_DATA } from "../../hooks/domains/useBuilderLogic";
import { useProject } from "../../contexts/ProjectContext";

const ALIGNMENTS: { id: SlotAlignment; icon: any }[] = [
  { id: "top-left", icon: AlignStartVertical },
  { id: "top-center", icon: AlignCenterVertical },
  { id: "top-right", icon: AlignEndVertical },
  { id: "middle-left", icon: AlignLeft },
  { id: "center", icon: AlignCenter },
  { id: "middle-right", icon: AlignRight },
  { id: "bottom-left", icon: AlignStartVertical },
  { id: "bottom-center", icon: AlignCenterVertical },
  { id: "bottom-right", icon: AlignEndVertical },
];

const RightSidebar: React.FC = () => {
  const {
    currentMode,
    slicerImage: imageMeta,
    frames,
    selectedIndex: selectedFrameIndex,
    setSelectedIndex: onSelectFrame,
    handleUpdateFrame: onUpdateFrame,
    handleDeleteFrame: onDeleteFrame,
    handleDuplicateFrame: onDuplicateFrame,
    handleToggleFrameVisibility: onToggleFrameVisibility,
    handleFrameToAsset: onFrameToAsset,
    builderCanvas,
    handleCreateCanvas: onCreateCanvas,
    selectedIndex: selectedSlotIndex,
    builderSlots,
    builderAssets,
    handleAddAsset: onAddAsset,
    handleDeleteAsset: onDeleteAsset,
    handleUpdateSlot: onUpdateSlot,
    animations,
    activeAnimationId,
    handleUpdateAnimation: onUpdateAnimation,
    playbackFrameIndex: selectedKeyframeIndex,
    handleUpdateKeyframe: onUpdateKeyframe,
    handleDeleteKeyframe: onDeleteKeyframe,
    handleDuplicateKeyframe: onDuplicateKeyframe,
    onionSkin,
    setOnionSkin,
  } = useProject();

  const selectedFrame = selectedFrameIndex !== null ? frames[selectedFrameIndex] : null;
  const activeAnimation = activeAnimationId
    ? animations.find((a) => a.id === activeAnimationId)
    : null;

  const [customW, setCustomW] = useState("1024");
  const [customH, setCustomH] = useState("1024");
  const [selectedRatio, setSelectedRatio] = useState("1:1");
  const [activeTab, setActiveTab] = useState<"layers" | "source" | "library">("layers");

  // Resizing Logic
  const [bottomPanelHeight, setBottomPanelHeight] = useState(280);
  const isResizingRef = useRef(false);

  const startResizing = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      isResizingRef.current = true;
      const startY = e.clientY;
      const startHeight = bottomPanelHeight;

      const handleMouseMove = (e: MouseEvent) => {
        if (!isResizingRef.current) return;
        const delta = startY - e.clientY;
        const newHeight = Math.min(Math.max(100, startHeight + delta), window.innerHeight - 150);
        setBottomPanelHeight(newHeight);
      };

      const handleMouseUp = () => {
        isResizingRef.current = false;
        window.removeEventListener("mousemove", handleMouseMove);
        window.removeEventListener("mouseup", handleMouseUp);
        document.body.style.cursor = "";
      };

      document.body.style.cursor = "row-resize";
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
    },
    [bottomPanelHeight],
  );

  // Handle Component
  const ResizeHandle = () => (
    <div
      onMouseDown={startResizing}
      className="h-2 bg-surface-panel border-y border-foreground/5 cursor-row-resize flex items-center justify-center hover:bg-foreground/5 group transition-colors shrink-0 z-20"
    >
      <GripHorizontal
        size={12}
        className="text-muted-foreground/20 group-hover:text-muted-foreground transition-colors"
      />
    </div>
  );

  useEffect(() => {
    if (builderCanvas) {
      setCustomW(builderCanvas.width.toString());
      setCustomH(builderCanvas.height.toString());
    }
  }, [builderCanvas]);

  const handleRatioChange = (ratio: string) => {
    setSelectedRatio(ratio);
    const preset = RATIO_PRESETS[ratio];
    if (preset) {
      setCustomW(preset.w.toString());
      setCustomH(preset.h.toString());
    }
  };

  const hasWorkspace = !!builderCanvas || !!imageMeta;

  if (currentMode === AppMode.BUILDER && !hasWorkspace) {
    return (
      <aside className="h-full flex flex-col items-center justify-center p-8 text-center bg-surface-panel border-l border-foreground/5">
        <div className="w-full animate-slide-in-right">
          <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-6 border border-foreground/10 mx-auto">
            <Monitor size={32} className="text-muted-foreground" />
          </div>
          <h3 className="text-sm font-bold text-foreground mb-2 uppercase tracking-widest">
            {phrase("Init Workspace")}
          </h3>
          <div className="space-y-4 w-full text-left">
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                <Maximize2 size={12} className="text-signal-text" /> {phrase("Aspect Ratio")}
              </label>
              <ChoiceField
                value={selectedRatio}
                onValueChange={(nextValue) => handleRatioChange(nextValue)}

              >
                {ASPECT_RATIOS.map((group) => (
                  <optgroup key={group.label} label={ui(group.label)}>
                    {group.items.map((ratio) => (
                      <option key={ratio} value={ratio}>
                        {ratio}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </ChoiceField>
            </div>
            <div className="flex items-center gap-2">
              <NumberControl
                value={parseInt(customW)}
                onChange={(v) => setCustomW(v.toString())}
                unit="w"
                className="flex-1"
                labelClassName="hidden"
              />
              <NumberControl
                value={parseInt(customH)}
                onChange={(v) => setCustomH(v.toString())}
                unit="h"
                className="flex-1"
                labelClassName="hidden"
              />
            </div>
            <Button variant="default"
              onClick={() => onCreateCanvas?.(parseInt(customW) || 1024, parseInt(customH) || 1024)}
              className="w-full py-2.5  text-xs flex items-center justify-center gap-2 "
            >
              <Plus size={16} /> {phrase("Create Workspace")}
            </Button>
          </div>
        </div>
      </aside>
    );
  }

  // COLLISION MODE
  if (currentMode === AppMode.COLLISION) {
    return (
      <aside className="h-full flex flex-col bg-surface-panel border-l border-foreground/5 overflow-hidden">
        <SectionHeader title={phrase("Hitbox")} icon={Target} />
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-6">
          {selectedFrame ? (
            <div className="space-y-6 animate-fade-in">
              <div className="bg-background/30 p-3 rounded-lg border border-foreground/5 flex items-center gap-3">
                <div className="w-8 h-8 rounded bg-destructive/20 flex items-center justify-center text-destructive-text">
                  <Shield size={16} />
                </div>
                <div>
                  <div className="text-xs font-bold text-muted-foreground uppercase">{phrase("Active Frame")}</div>
                  <div className="text-xs font-mono text-foreground">ID #{selectedFrame.id}</div>
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  {phrase("Physics Boxes")}
                </label>
                <div className="grid grid-cols-1 gap-2">
                  <Button variant="secondary" className="w-full flex items-center justify-between p-3 group">
                    <div className="flex items-center gap-3">
                      <Zap size={14} className="text-destructive-text" />
                      <span className="text-xs text-foreground">{phrase("Add Damage Box")}</span>
                    </div>
                    <Plus
                      size={14}
                      className="opacity-0 group-hover:opacity-100 text-destructive-text transition-opacity"
                    />
                  </Button>
                  <Button variant="secondary" className="w-full flex items-center justify-between p-3 group">
                    <div className="flex items-center gap-3">
                      <Shield size={14} className="text-signal-text" />
                      <span className="text-xs text-foreground">{phrase("Add Guard Box")}</span>
                    </div>
                    <Plus
                      size={14}
                      className="opacity-0 group-hover:opacity-100 text-signal-text transition-opacity"
                    />
                  </Button>
                </div>
              </div>

            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-muted-foreground opacity-30 text-center py-20">
              <Target size={40} className="mb-4" />
              <p className="text-ui font-medium">
                {phrase("Select frame to add col")}
              </p>
            </div>
          )}
        </div>

        <ResizeHandle />

        <div style={{ height: bottomPanelHeight }} className="shrink-0 border-t border-foreground/5">
          <FrameList
            frames={frames || []}
            imageMeta={imageMeta || null}
            selectedIndex={selectedFrameIndex ?? null}
            onSelectFrame={(idx) => onSelectFrame?.(idx)}
            onDeleteFrame={(idx) => onDeleteFrame?.(idx)}
            onToAsset={(id) => onFrameToAsset?.(id)}
          />
        </div>
      </aside>
    );
  }

  if (activeAnimation && onUpdateAnimation) {
    return (
      <aside className="h-full flex flex-col bg-surface-panel border-l border-foreground/5 overflow-hidden">
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          <AnimationProperties
            animation={activeAnimation}
            keyframeIndex={selectedKeyframeIndex ?? null}
            onUpdateAnim={onUpdateAnimation}
            onUpdateKeyframe={onUpdateKeyframe}
            onDeleteKeyframe={onDeleteKeyframe}
            onDuplicateKeyframe={onDuplicateKeyframe}
            onionSkin={onionSkin}
            setOnionSkin={setOnionSkin}
          />
        </div>

        <ResizeHandle />

        <div style={{ height: bottomPanelHeight }} className="shrink-0 border-t border-foreground/5">
          <FrameList
            frames={frames || []}
            imageMeta={imageMeta || null}
            builderSlots={builderSlots}
            builderAssets={builderAssets}
            selectedIndex={selectedFrameIndex ?? null}
            onSelectFrame={(idx) => onSelectFrame?.(idx)}
            onDeleteFrame={(idx) => onDeleteFrame?.(idx)}
            onToAsset={(id) => onFrameToAsset?.(id)}
            onToggleVisibility={onToggleFrameVisibility}
          />
        </div>
      </aside>
    );
  }

  if (currentMode === AppMode.BUILDER) {
    const selectedSlotData = selectedSlotIndex !== null ? builderSlots?.[selectedSlotIndex!] : null;

    const updateSlot = (patch: Partial<SlotData>) => {
      if (selectedSlotData) {
        const newData = { ...selectedSlotData, ...patch };
        if (patch.scaleX !== undefined && selectedSlotData.lockAspect)
          newData.scaleY = patch.scaleX;
        if (patch.scaleY !== undefined && selectedSlotData.lockAspect)
          newData.scaleX = patch.scaleY;
        onUpdateSlot?.(selectedSlotData.gridIndex, newData);
      }
    };

    const resetSlot = () => {
      if (selectedSlotData) {
        onUpdateSlot?.(
          selectedSlotData.gridIndex,
          DEFAULT_SLOT_DATA(selectedSlotData.gridIndex, selectedSlotData.assetId),
        );
      }
    };

    return (
      <div className="h-full flex flex-col bg-surface-panel border-l border-foreground/5 overflow-hidden">
        <SectionHeader
          title={phrase("Slot Inspector")}
          icon={LayoutGrid}
          action={
            selectedSlotData && (
              <Button variant="ghost"
                onClick={resetSlot}
                className="p-1"
                title={phrase("Reset Slot")}
              >
                <RotateCcw size={14} />
              </Button>
            )
          }
        />

        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {selectedSlotData ? (
            <div className="p-4 space-y-6 animate-fade-in">
              <div className="flex items-center gap-3 bg-background/30 p-2 rounded-lg border border-foreground/5">
                <div className="w-10 h-10 bg-checkered rounded overflow-hidden shrink-0 flex items-center justify-center border border-foreground/10">
                  {builderAssets?.find((a) => a.id === selectedSlotData.assetId) && (
                    <img
                      src={builderAssets.find((a) => a.id === selectedSlotData.assetId)!.src}
                      className="max-w-full max-h-full object-contain"
                      alt={phrase("asset")}
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-signal-text uppercase tracking-widest">
                    {phrase("Cell #")}{ui(selectedSlotData.gridIndex)}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {builderAssets?.find((a) => a.id === selectedSlotData.assetId)?.name ||
                      "Unknown Asset"}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                  {phrase("Alignment Point")}
                </label>
                <div className="grid grid-cols-3 gap-1 bg-background/20 p-1 rounded-lg w-fit mx-auto border border-foreground/5">
                  {ALIGNMENTS.map((align, i) => (
                    <Button variant="default"
                      key={i}
                      onClick={() => updateSlot({ alignment: align.id })}
                      className={`w-10 h-10 rounded flex items-center justify-center transition-all ${selectedSlotData.alignment === align.id ? "bg-signal text-signal-foreground shadow-sm" : "text-muted-foreground hover:bg-foreground/5"}`}
                    >
                      <align.icon size={16} className={align.id === "center" ? "" : "opacity-60"} />
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 pt-4 border-t border-foreground/5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                    {phrase("Transform")}
                  </label>
                </div>

                {/* Enhanced Rotation Controls */}
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <NumberControl
                      icon={RotateCw}
                      label={phrase("Rot")}
                      value={selectedSlotData.rotation}
                      onChange={(v) => updateSlot({ rotation: v })}
                      min={-360}
                      max={360}
                      unit="°"
                      labelClassName="w-8 text-xs"
                    />
                  </div>
                  <Button variant="secondary"
                    onClick={() => updateSlot({ rotation: selectedSlotData.rotation - 90 })}
                    className="p-2 "
                    title="-90°"
                  >
                    <RotateCcw size={14} />
                  </Button>
                  <Button variant="secondary"
                    onClick={() => updateSlot({ rotation: selectedSlotData.rotation + 90 })}
                    className="p-2 "
                    title="+90°"
                  >
                    <RotateCw size={14} />
                  </Button>
                </div>

                <NumberControl
                  icon={Ghost}
                  label={phrase("Opacity")}
                  value={selectedSlotData.opacity * 100}
                  onChange={(v) => updateSlot({ opacity: v / 100 })}
                  min={0}
                  max={100}
                  slider
                  unit="%"
                  labelClassName="w-16 text-xs"
                />
              </div>

              <div className="space-y-3 pt-4 border-t border-foreground/5">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">
                  {phrase("Geometry")}
                </label>

                {/* New Flip Controls */}
                <div className="grid grid-cols-2 gap-2 mb-3">
                  <Button variant="default"
                    onClick={() => updateSlot({ flipX: !selectedSlotData.flipX })}
                    className={`py-2 px-3 rounded-lg flex items-center justify-center gap-2 text-xs font-bold border transition-all  ${selectedSlotData.flipX ? "bg-signal text-signal-foreground border-signal" : "bg-secondary border-foreground/10 text-muted-foreground hover:text-foreground hover:bg-foreground/5"}`}
                  >
                    <FlipHorizontal size={14} /> {phrase("Flip Hor")}
                  </Button>
                  <Button variant="default"
                    onClick={() => updateSlot({ flipY: !selectedSlotData.flipY })}
                    className={`py-2 px-3 rounded-lg flex items-center justify-center gap-2 text-xs font-bold border transition-all  ${selectedSlotData.flipY ? "bg-signal text-signal-foreground border-signal" : "bg-secondary border-foreground/10 text-muted-foreground hover:text-foreground hover:bg-foreground/5"}`}
                  >
                    <FlipVertical size={14} /> {phrase("Flip Ver")}
                  </Button>
                </div>

                <ChoiceField
                  value={selectedSlotData.fitMode}
                  onValueChange={(nextValue) => updateSlot({ fitMode: nextValue as any })}

                >
                  <option value="fit">{phrase("Contain (Fit)")}</option>
                  <option value="fill">{phrase("Cover (Fill)")}</option>
                  <option value="original">{phrase("Original Size")}</option>
                  <option value="stretch">{phrase("Stretch to Cell")}</option>
                </ChoiceField>
              </div>
            </div>
          ) : selectedFrame ? (
            <div className="animate-fade-in">
              <FrameProperties
                frame={selectedFrame}
                onUpdate={onUpdateFrame!}
                onCommit={onUpdateFrame!}
                onToAsset={onFrameToAsset}
                onDuplicate={onDuplicateFrame}
              />
            </div>
          ) : (
            <div className="p-10 text-center flex flex-col items-center justify-center h-full opacity-30">
              <Box size={32} className="mb-2" />
              <p className="text-ui font-medium">
                {phrase("Select cell or frame")}
              </p>
            </div>
          )}
        </div>

        <ResizeHandle />

        <div className="flex items-center gap-1 p-1 bg-foreground/5 border-b border-foreground/5 shrink-0">
          <Button variant="default"
            onClick={() => setActiveTab("layers")}
            className={`flex-1 flex items-center justify-center gap-2 py-2 rounded text-xs font-bold uppercase transition-all ${activeTab === "layers" ? "bg-signal text-signal-foreground" : "text-muted-foreground hover:bg-foreground/5"}`}
          >
            <Layers size={12} /> {phrase("Composition")}
          </Button>
          <Button variant="default"
            onClick={() => setActiveTab("library")}
            className={`flex-1 flex items-center justify-center gap-2 py-2 rounded text-xs font-bold uppercase transition-all ${activeTab === "library" ? "bg-signal text-signal-foreground" : "text-muted-foreground hover:bg-foreground/5"}`}
          >
            <Box size={12} /> {phrase("Library")}
          </Button>
        </div>

        <div
          style={{ height: bottomPanelHeight }}
          className="overflow-y-auto custom-scrollbar bg-background/10 shrink-0"
        >
          {activeTab === "layers" && (
            <FrameList
              frames={frames || []}
              imageMeta={imageMeta || null}
              builderSlots={builderSlots}
              builderAssets={builderAssets}
              selectedIndex={selectedFrameIndex ?? null}
              onSelectFrame={(idx) => onSelectFrame?.(idx)}
              onDeleteFrame={(idx) => onDeleteFrame?.(idx)}
              onToAsset={(id) => onFrameToAsset?.(id)}
              onToggleVisibility={onToggleFrameVisibility}
            />
          )}
          {activeTab === "library" && (
            <div className="animate-fade-in h-full">
              <AssetLibrary
                builderAssets={builderAssets}
                onAddAsset={onAddAsset}
                onDeleteAsset={onDeleteAsset}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <aside className="h-full flex flex-col items-center justify-center p-8 text-center bg-surface-panel border-l border-foreground/5 opacity-40">
      <Box size={48} className="mb-4 text-muted-foreground stroke-1" />
      <p className="text-xs font-semibold text-muted-foreground">{phrase("No selection")}</p>
    </aside>
  );
};

export default RightSidebar;
