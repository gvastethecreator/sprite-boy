import type {
  CompositionLayout,
  EntityId,
  ISO8601Timestamp,
  LayerTransform,
  ProjectCommand,
  StudioProject,
} from "../../../core/project";
import type { DeepReadonly } from "../../../core/stores";
import { compositionCellForPoint,createCompositionGridCells, resolveCompositionDropTransform, resolveCompositionLayout } from "./compositionLayout";

export interface CompositionGridReflowPatch {
  readonly width?: number;
  readonly height?: number;
  readonly layout?: CompositionLayout;
}

function sourceDimensions(
  project: DeepReadonly<StudioProject>,
  layer: DeepReadonly<StudioProject["layers"][string]>,
): { readonly width: number; readonly height: number } | null {
  if (layer.source.type === "asset") {
    const asset = project.assets[layer.source.id];
    return asset ? { width: asset.width, height: asset.height } : null;
  }
  const region = project.regions[layer.source.id];
  return region ? { width: region.bounds.width, height: region.bounds.height } : null;
}

function sameTransform(left: DeepReadonly<LayerTransform>, right: LayerTransform): boolean {
  return left.x === right.x && left.y === right.y &&
    left.scaleX === right.scaleX && left.scaleY === right.scaleY &&
    left.rotation === right.rotation && left.opacity === right.opacity &&
    left.flipX === right.flipX && left.flipY === right.flipY;
}

/**
 * Build explicit layer updates for grid-managed layers. Keeping these updates
 * in a batch makes canvas/layout edits honest in impact analysis and undo.
 */
export function createGridLayerReflowCommands(
  project: DeepReadonly<StudioProject>,
  compositionId: EntityId,
  patch: CompositionGridReflowPatch,
  issuedAt: ISO8601Timestamp,
): readonly ProjectCommand[] {
  const composition = project.compositions[compositionId];
  if (!composition) return [];
  const nextComposition = {
    width: patch.width ?? composition.width,
    height: patch.height ?? composition.height,
    layout: patch.layout ?? resolveCompositionLayout(composition),
  };
  const layout = resolveCompositionLayout(nextComposition);
  if (layout.mode !== "grid") return [];
  if (
    !Number.isSafeInteger(layout.rows) || layout.rows < 1 || layout.rows > 12 ||
    !Number.isSafeInteger(layout.columns) || layout.columns < 1 || layout.columns > 12 ||
    !Number.isSafeInteger(layout.gap) || layout.gap < 0 || layout.gap > 1_024 ||
    !Number.isSafeInteger(nextComposition.width) || nextComposition.width < 1 ||
    !Number.isSafeInteger(nextComposition.height) || nextComposition.height < 1 ||
    layout.gap * (layout.columns - 1) >= nextComposition.width ||
    layout.gap * (layout.rows - 1) >= nextComposition.height
  ) return [];
  const maximumCell = layout.rows * layout.columns - 1;
  const commands: ProjectCommand[] = [];
  for (const layerId of composition.layerIds) {
    const layer = project.layers[layerId];
    if (!layer || layer.cellIndex === undefined) continue;
    const source = sourceDimensions(project, layer);
    if (!source) continue;
    const cellIndex = Math.min(layer.cellIndex, maximumCell);
    const placement = resolveCompositionDropTransform({
      composition: nextComposition,
      source,
      cellIndex,
    });
    const transform: LayerTransform = {
      ...layer.transform,
      x: placement.x,
      y: placement.y,
      scaleX: placement.scaleX,
      scaleY: placement.scaleY,
    };
    if (cellIndex === layer.cellIndex && sameTransform(layer.transform, transform)) continue;
    commands.push({
      type: "layer.update",
      layerId,
      patch: {
        transform,
        ...(cellIndex === layer.cellIndex ? {} : { cellIndex }),
        updatedAt: issuedAt,
      },
    });
  }
  return Object.freeze(commands);
}

/** Move layers with their cells, retaining their offset from the cell center. */
export function gridCellCommands(project: DeepReadonly<StudioProject>, compositionId: EntityId, cell: number, swapWith?: number): ProjectCommand[] {
  const composition=project.compositions[compositionId];
  const layout=resolveCompositionLayout(composition);
  if(layout.mode!=="grid")return [];
  const cells=createCompositionGridCells(composition,layout);
  const layers=composition.layerIds.map(id=>project.layers[id]);
  const at=(position:number)=>layers.filter(l=>(l.cellIndex??compositionCellForPoint(composition,l.transform))===position);
  const moved=(from:number,to:number)=>at(from).map(layer=>({
    layer,
    transform:{...layer.transform,x:layer.transform.x+cells[to].centerX-cells[from].centerX,y:layer.transform.y+cells[to].centerY-cells[from].centerY},
    cellIndex:to,
  }));
  if(swapWith!==undefined){
    if(cell===swapWith||!cells[swapWith]||!cells[cell])return [];
    return [...moved(swapWith,cell),...moved(cell,swapWith)].map(({layer,transform,cellIndex})=>({type:"layer.update",layerId:layer.id,patch:{transform,cellIndex}}));
  }
  if(!cells[cell]||at(cell).length)return [];
  const previous=[cell-1,cell-layout.columns].find(i=>i>=0&&at(i).length);
  if(previous===undefined)return [];
  const timestamp=new Date().toISOString();
  return moved(previous,cell).map(({layer,transform,cellIndex})=>({type:"layer.add",compositionId,layer:{...layer,id:crypto.randomUUID(),cellIndex,transform,createdAt:timestamp,updatedAt:timestamp}}));
}
