import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import { ChoiceField } from "@/components/common/ChoiceField";
import { Grid3X3, ImagePlus, Maximize2, MousePointer2 } from "lucide-react";
import { useRef, useState } from "react";

import type { Composition, CompositionLayout, EntityId } from "../../../core/project";
import type { DeepReadonly, ProjectStore } from "../../../core/stores";
import { DEFAULT_GRID_LAYOUT, resolveCompositionLayout } from "./compositionLayout";
import { edit } from "../../../core/engine/edit";
import { gridCellCommands } from "./gridLayerPlacement";
import { applyCompositionLayout } from "./compositionLayoutEditor";

export interface ComposeLayoutToolbarProps {
  readonly store: ProjectStore;
  readonly composition: DeepReadonly<Composition>;
  readonly selectedCell: number;
  readonly busy?: boolean;
  readonly onSelectedCellChange: (cell: number) => void;
  readonly onImport: () => void;
  readonly onOpenCanvasSettings?: () => void;
}

let commandIdentity = 0;

function commandId(): EntityId {
  commandIdentity += 1;
  return `compose-layout-${Date.now().toString(36)}-${commandIdentity.toString(36)}`;
}

export function ComposeLayoutToolbar({
  store,
  composition,
  selectedCell,
  busy = false,
  onSelectedCellChange,
  onImport,
  onOpenCanvasSettings,
}: ComposeLayoutToolbarProps) {
  const layout = resolveCompositionLayout(composition);
  const [error, setError] = useState<string | null>(null);
  function changeCell(swapWith?:number){
    try{
      const commands=gridCellCommands(store.getSnapshot().project,composition.id,selectedCell,swapWith);
      if(!commands.length)throw Error(swapWith===undefined?"Choose an empty cell with an image to the left or above.":"Choose another cell with an image to swap.");
      edit(store,...commands);
      setError(null);
    }catch(e){setError(e instanceof Error?e.message:"Could not edit the grid.")}
  }
  const errorRef = useRef<HTMLParagraphElement>(null);
  const update = (next: CompositionLayout) => {
    const result = applyCompositionLayout(store, {
      compositionId: composition.id,
      layout: next,
      commandId: commandId(),
      issuedAt: new Date().toISOString(),
    });
    if (!result.ok) {
      setError(result.message);
      queueMicrotask(() => errorRef.current?.focus({ preventScroll: true }));
      return;
    }
    setError(null);
    if (next.mode === "grid") {
      onSelectedCellChange(Math.min(selectedCell, next.rows * next.columns - 1));
    }
  };

  return (
    <div className="shrink-0 border-b border-foreground/10 bg-surface-panel/92" data-compose-layout-mode={layout.mode}>
      <div className="flex min-h-11 flex-wrap items-center gap-2 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2 pr-1">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-foreground/10 bg-background/20 text-muted-foreground">
            <Maximize2 size={13} aria-hidden="true" />
          </span>
          <span className="font-mono text-xs text-muted-foreground">
            {composition.width} × {composition.height}
          </span>
        </div>

        <div role="radiogroup" aria-label={phrase("Canvas layout")} className="flex rounded-md border border-foreground/10 bg-background/20 p-0.5">
          <Button size="sm" variant={layout.mode === "free" ? "default" : "ghost"}
            type="button"
            role="radio"
            aria-checked={layout.mode === "free"}
            disabled={busy}
            onClick={() => update({ mode: "free" })}
            className="items-center gap-1.5 rounded px-2.5 text-xs font-semibold"
          >
            <MousePointer2 size={12} aria-hidden="true" /> {phrase("Free")}
          </Button>
          <Button size="sm" variant={layout.mode === "grid" ? "default" : "ghost"}
            type="button"
            role="radio"
            aria-checked={layout.mode === "grid"}
            disabled={busy}
            onClick={() => update(layout.mode === "grid" ? layout : DEFAULT_GRID_LAYOUT)}
            className="items-center gap-1.5 rounded px-2.5 text-xs font-semibold"
          >
            <Grid3X3 size={12} aria-hidden="true" /> {phrase("Grid")}
          </Button>
        </div>

        {layout.mode === "grid" ? (
          <fieldset className="flex flex-wrap items-center gap-2" disabled={busy}>
            <legend className="sr-only">{phrase("Grid dimensions")}</legend>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              {phrase("Rows")}
              <ChoiceField
                aria-label={phrase("Grid rows")}
                value={layout.rows}
                onValueChange={(nextValue) => update({ ...layout, rows: Number(nextValue) })}

              >
                {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => <option key={value}>{value}</option>)}
              </ChoiceField>
            </label>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              {phrase("Columns")}
              <ChoiceField
                aria-label={phrase("Grid columns")}
                value={layout.columns}
                onValueChange={(nextValue) => update({ ...layout, columns: Number(nextValue) })}

              >
                {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => <option key={value}>{value}</option>)}
              </ChoiceField>
            </label>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              {phrase("Gap")}
              <ChoiceField
                aria-label={phrase("Grid gap")}
                value={layout.gap}
                onValueChange={(nextValue) => update({ ...layout, gap: Number(nextValue) })}

              >
                {[0, 1, 2, 4, 8, 16, 24, 32].map((value) => <option key={value} value={value}>{value}px</option>)}
              </ChoiceField>
            </label>
            <Button variant="ghost" className="px-2 py-1 text-xs" type="button" disabled={busy} onClick={()=>changeCell()}>{phrase("Smart fill")}</Button>
            <ChoiceField  aria-label={phrase("Swap cell with")} disabled={busy} value="" onValueChange={(nextValue) =>changeCell(Number(nextValue))}>
              <option value="" disabled>{phrase("Swap with…")}</option>
              {Array.from({length:layout.rows*layout.columns},(_,i)=><option key={i} value={i} disabled={i===selectedCell}>{phrase("Cell")} {i+1}</option>)}
            </ChoiceField>
            <span className="rounded bg-signal/10 px-2 py-1 font-mono text-xs text-signal-text">
              {phrase("Cell")} {selectedCell + 1}/{layout.rows * layout.columns}
            </span>
          </fieldset>
        ) : null}

        <div className="ml-auto flex items-center gap-2">
          {onOpenCanvasSettings ? (
            <Button variant="secondary"
              type="button"
              onClick={onOpenCanvasSettings}
              className="inline-flex min-h-8 items-center px-3 text-xs xl:hidden"
            >
              {phrase("Canvas settings")}
            </Button>
          ) : null}
          <Button variant="default"
            type="button"
            disabled={busy}
            onClick={onImport}
            className=" inline-flex min-h-8 items-center gap-1.5 px-3 text-xs disabled:cursor-wait disabled:opacity-55"
          >
            <ImagePlus size={13} aria-hidden="true" /> {ui(busy ? "Importing…" : layout.mode === "grid" ? "Add to cell" : "Add image")}
          </Button>
        </div>
      </div>
      {error ? <p ref={errorRef} tabIndex={-1} role="alert" className="border-t border-destructive/20 bg-destructive/10 px-3 py-1.5 text-xs text-destructive-text">{ui(error)}</p> : null}
    </div>
  );
}

export default ComposeLayoutToolbar;
