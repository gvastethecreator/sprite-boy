import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import { ChoiceField } from "@/components/common/ChoiceField";
import { Input } from "@/the-kit/components/ui/input";
import React from "react";
import { Box, Copy, Eye, EyeOff, Hand, MousePointer2, Plus, Shapes, Trash2, Wand2 } from "lucide-react";
import type { SpriteDetectOptions, StrayFragment } from "sprite-detect";
import { SliderControl } from "../../../components/toolcraft";
import type { DeepReadonly } from "../../../core/stores";
import type { EntityId, StudioProject } from "../../../core/project";
import { WandSelectionProbe } from "./WandSelectionProbe";
import type { WandSelectionMode, WandSelectionSnapshot } from "./wandSelection";

export type IrregularToolMode = "wand" | "manual" | "sprites";

const SPRITE_OPTION_FIELDS = [
  ["alphaHigh", "Solid alpha", 1, 255],
  ["alphaLow", "Edge alpha", 1, 255],
  ["haloRadius", "Halo px", 0, 64],
  ["minStrongPixels", "Min solid px", 1, 100000],
] as const;

export interface ManualRegionDraft {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface IrregularSliceToolsProps {
  readonly project: DeepReadonly<StudioProject>;
  readonly sourceAssetId: EntityId | null;
  readonly selection: WandSelectionSnapshot;
  readonly toolMode: IrregularToolMode;
  readonly wandMode: WandSelectionMode;
  readonly wandAlphaThreshold: number;
  readonly wandConnectivity: 4 | 8;
  readonly manualDraft: ManualRegionDraft;
  readonly selectedRegionId: EntityId | null;
  readonly spriteCount: number;
  readonly spriteOptions: SpriteDetectOptions;
  /** Null until a detection runs for the current source. */
  readonly spriteStrays: readonly StrayFragment[] | null;
  readonly busy?: boolean;
  readonly error?: string | null;
  readonly onToolModeChange: (mode: IrregularToolMode) => void;
  readonly onWandModeChange: (mode: WandSelectionMode) => void;
  readonly onWandAlphaThresholdChange: (value: number) => void;
  readonly onWandConnectivityChange: (value: 4 | 8) => void;
  readonly onCancelSelection: () => void;
  readonly onManualDraftChange: (patch: Partial<ManualRegionDraft>) => void;
  readonly onCreateManual: () => void;
  readonly onApplyManual: () => void;
  readonly onDeleteRegion: () => void;
  readonly onDuplicateRegion: () => void;
  readonly onToggleHidden: () => void;
  readonly onConvertToAsset: () => void;
  readonly onSelectRegion: (regionId: EntityId) => void;
  readonly onSpriteCountChange: (count: number) => void;
  readonly onSpriteOptionsChange: (patch: Partial<SpriteDetectOptions>) => void;
  readonly onDetectSprites: () => void;
}

function numberValue(value: string, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function IrregularSliceTools({
  project,
  sourceAssetId,
  selection,
  toolMode,
  wandMode,
  wandAlphaThreshold,
  wandConnectivity,
  manualDraft,
  selectedRegionId,
  spriteCount,
  spriteOptions,
  spriteStrays,
  busy = false,
  error = null,
  onToolModeChange,
  onWandModeChange,
  onWandAlphaThresholdChange,
  onWandConnectivityChange,
  onCancelSelection,
  onManualDraftChange,
  onCreateManual,
  onApplyManual,
  onDeleteRegion,
  onDuplicateRegion,
  onToggleHidden,
  onConvertToAsset,
  onSelectRegion,
  onSpriteCountChange,
  onSpriteOptionsChange,
  onDetectSprites,
}: IrregularSliceToolsProps) {
  const regions = project.rootOrder.regionIds
    .map((id) => project.regions[id])
    .filter((region): region is NonNullable<typeof region> => Boolean(region) && region.assetId === sourceAssetId);
  const selectedRegion = selectedRegionId
    ? regions.find((region) => region.id === selectedRegionId)
    : undefined;
  const hasSource = sourceAssetId !== null;

  return (
    <section aria-labelledby="irregular-slice-tools-title" className="border-t border-foreground/8 bg-surface-panel/80">
      <div className="flex h-10 items-center justify-between border-b border-foreground/8 px-3">
        <h2 id="irregular-slice-tools-title" className="text-xs font-semibold tracking-wide text-foreground">
          {phrase("Irregular regions")}
        </h2>
        <span className="font-mono text-xs text-muted-foreground">{regions.length}</span>
      </div>

      <div className="space-y-3 p-3">
        <div role="tablist" aria-label={phrase("Irregular region tool")} className="grid grid-cols-3 gap-1 rounded-md border border-foreground/10 bg-background/20 p-0.5">
          <Button variant={toolMode === "wand" ? "default" : "ghost"} type="button" role="tab" aria-selected={toolMode === "wand"} onClick={() => onToolModeChange("wand")} size="sm" className="items-center justify-center gap-1.5 rounded text-xs font-semibold">
            <Wand2 size={12} aria-hidden="true" /> {phrase("Wand")}
          </Button>
          <Button variant={toolMode === "manual" ? "default" : "ghost"} type="button" role="tab" aria-selected={toolMode === "manual"} onClick={() => onToolModeChange("manual")} size="sm" className="items-center justify-center gap-1.5 rounded text-xs font-semibold">
            <MousePointer2 size={12} aria-hidden="true" /> {phrase("Manual")}
          </Button>
          <Button variant={toolMode === "sprites" ? "default" : "ghost"} type="button" role="tab" aria-selected={toolMode === "sprites"} onClick={() => onToolModeChange("sprites")} size="sm" className="items-center justify-center gap-1.5 rounded text-xs font-semibold">
            <Shapes size={12} aria-hidden="true" /> {phrase("Sprites")}
          </Button>
        </div>

        {toolMode === "wand" ? (
          <div className="space-y-3" role="tabpanel" aria-label={phrase("Magic wand controls")}>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-foreground/10 bg-background/20 p-1">
              {(["replace", "add", "subtract"] as const).map((mode) => (
                <Button variant="ghost" key={mode} type="button" aria-pressed={wandMode === mode} disabled={!hasSource} onClick={() => onWandModeChange(mode)} className={`min-h-8 rounded-md text-xs font-bold uppercase ${wandMode === mode ? "bg-signal/20 text-signal-text" : "text-muted-foreground hover:bg-foreground/5"}`}>
                  {ui(mode)}
                </Button>
              ))}
            </div>
            <SliderControl
              name="Wand alpha threshold"
              min={0}
              max={255}
              step={1}
              value={wandAlphaThreshold}
              disabled={!hasSource || busy}
              baseValue={0}
              onValueChange={onWandAlphaThresholdChange}
            />
            <label className="block text-xs font-semibold text-muted-foreground">
              {phrase("Connectivity")}
              <ChoiceField aria-label={phrase("Wand connectivity")} value={wandConnectivity} onValueChange={(nextValue) => onWandConnectivityChange(Number(nextValue) as 4 | 8)} >
                <option value={4}>{phrase("4-neighbor")}</option>
                <option value={8}>{phrase("8-neighbor")}</option>
              </ChoiceField>
            </label>
            <div className="rounded-lg border border-foreground/10 bg-background/20 p-2">
              {selection.components.length > 0 ? <WandSelectionProbe selection={selection} title={phrase("Current wand selection")} /> : <p className="py-4 text-center text-xs text-muted-foreground">{phrase("No selection")}</p>}
              <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>{selection.components.length} · {ui(selection.mask?.pixelCount ?? 0)} px</span>
                <Button variant="ghost" type="button" onClick={onCancelSelection} disabled={selection.components.length === 0} className="px-2 py-1 disabled:opacity-40">{phrase("Clear")}</Button>
              </div>
            </div>
          </div>
        ) : toolMode === "sprites" ? (
          <div className="space-y-3" role="tabpanel" aria-label={phrase("Sprite detection controls")}>
            <p className="text-xs leading-4 text-muted-foreground">{phrase("Splits the sheet by alpha into one Region per sprite. Running it again replaces the previous detection.")}</p>
            <label className="block text-ui font-medium text-muted-foreground">
              {phrase("Sprites (0 = auto)")}
              <Input aria-label={phrase("Sprite count")} type="number" min={0} step={1} value={spriteCount} onChange={(event) => onSpriteCountChange(Math.max(0, Math.round(numberValue(event.target.value, spriteCount))))} className="min-w-0 w-full" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {SPRITE_OPTION_FIELDS.map(([field, label, min, max]) => (
                <label key={field} className="text-ui font-medium text-muted-foreground">
                  {ui(label)}
                  <Input aria-label={ui(label)} type="number" min={min} max={max} step={1} value={spriteOptions[field]} onChange={(event) => onSpriteOptionsChange({ [field]: numberValue(event.target.value, spriteOptions[field]) })} className="min-w-0 w-full" />
                </label>
              ))}
            </div>
            <Button variant="ghost" size="sm" type="button" disabled={!hasSource || busy} onClick={onDetectSprites} className="inline-flex min-h-8 w-full items-center justify-center gap-1.5 text-xs disabled:opacity-40"><Shapes size={13} aria-hidden="true" /> {phrase("Detect sprites")}</Button>
            {spriteStrays && spriteStrays.length > 0 ? (
              <div className="rounded-lg border border-warning/20 bg-warning/5 p-2" aria-label={phrase("Excluded strays")}>
                <p className="text-xs font-bold text-warning-text">{spriteStrays.length} {ui(spriteStrays.length === 1 ? "stray" : "strays")} {phrase("excluded")}</p>
                <ul className="mt-1 max-h-20 space-y-0.5 overflow-auto font-mono text-xs text-muted-foreground">
                  {spriteStrays.map((stray) => <li key={`${stray.cell.x},${stray.cell.y}`}>{stray.cell.x},{stray.cell.y} · {stray.cell.w}×{stray.cell.h} · {ui(stray.pixelCount)} px</li>)}
                </ul>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3" role="tabpanel" aria-label={phrase("Manual region controls")}>
            <div className="grid grid-cols-2 gap-2">
              {(["x", "y", "width", "height"] as const).map((field) => (
                <label key={field} className="text-ui font-medium text-muted-foreground">
                  {ui(field)}
                  <Input aria-label={ui(`Region ${field}`)} type="number" min={field === "width" || field === "height" ? 1 : 0} value={manualDraft[field]} onChange={(event) => onManualDraftChange({ [field]: numberValue(event.target.value, manualDraft[field]) })} className="min-w-0 w-full" />
                </label>
              ))}
            </div>
            <Button variant="ghost" size="sm" type="button" disabled={!hasSource || busy} onClick={onCreateManual} className="inline-flex min-h-8 w-full items-center justify-center gap-1.5 text-xs disabled:opacity-40"><Plus size={13} aria-hidden="true" /> {phrase("Create region")}</Button>
            {selectedRegion ? (
              <div className="space-y-2 rounded-lg border border-foreground/10 bg-background/20 p-2">
                <p className="truncate text-xs font-bold text-foreground">{selectedRegion.name ?? selectedRegion.id}</p>
                <div className="grid grid-cols-2 gap-1">
                  <Button variant="secondary" type="button" disabled={busy} onClick={onApplyManual} className="inline-flex min-h-8 items-center justify-center gap-1 text-xs disabled:opacity-40"><Box size={11} aria-hidden="true" /> {phrase("Apply")}</Button>
                  <Button variant="secondary" type="button" disabled={busy} onClick={onDuplicateRegion} className="inline-flex min-h-8 items-center justify-center gap-1 text-xs disabled:opacity-40"><Copy size={11} aria-hidden="true" /> {phrase("Duplicate")}</Button>
                  <Button variant="secondary" type="button" disabled={busy} onClick={onToggleHidden} className="inline-flex min-h-8 items-center justify-center gap-1 text-xs disabled:opacity-40">{selectedRegion.hidden ? <Eye size={11} aria-hidden="true" /> : <EyeOff size={11} aria-hidden="true" />} {ui(selectedRegion.hidden ? "Show" : "Hide")}</Button>
                  <Button variant="ghost" type="button" disabled={busy} onClick={onDeleteRegion} className="inline-flex min-h-8 items-center justify-center gap-1 text-xs text-destructive-text disabled:opacity-40"><Trash2 size={11} aria-hidden="true" /> {phrase("Delete")}</Button>
                </div>
                <Button variant="ghost" size="sm" type="button" disabled={busy} onClick={onConvertToAsset} className="inline-flex min-h-8 w-full items-center justify-center gap-1 text-xs text-success-text disabled:opacity-40"><Hand size={11} aria-hidden="true" /> {phrase("Convert to Asset")}</Button>
              </div>
            ) : null}
            <div className="max-h-28 space-y-1 overflow-auto" aria-label={phrase("Region list")}>
              {regions.map((region) => <Button variant="ghost" key={region.id} type="button" aria-pressed={selectedRegionId === region.id} onClick={() => onSelectRegion(region.id)} className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs ${selectedRegionId === region.id ? "bg-signal/15 text-signal-text" : "text-muted-foreground hover:bg-foreground/5"}`}><span className="truncate">{region.name ?? region.id}</span><span className="shrink-0 font-mono">{region.bounds.x},{region.bounds.y} · {region.bounds.width}×{region.bounds.height}</span></Button>)}
            </div>
          </div>
        )}
        {error ? <p role="alert" className="text-xs leading-4 text-destructive-text">{ui(error)}</p> : null}
      </div>
    </section>
  );
}

export default IrregularSliceTools;
