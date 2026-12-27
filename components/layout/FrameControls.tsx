import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import { Checkbox } from "@/the-kit/components/ui/checkbox";
import { ChoiceField } from "@/components/common/ChoiceField";
import React from "react";
import { FlipHorizontal, FlipVertical, RotateCcw, RotateCw } from "lucide-react";
import type {
  Dimensions,
  LayerTransform,
  Point,
  CollisionShape,
  CollisionShapeType,
  Rect,
} from "../../core/project";
import { Field, NameField } from "./Fields";
import { identity } from "../../core/engine/timeline";

export const btn = "sb-btn",
  primary = "sb-btn sb-primary";
const labels = ["TL", "T", "TR", "L", "C", "R", "BL", "B", "BR"];
export function Anchors({ apply }: { apply: (u: number, v: number) => void }) {
  return (
    <div className="ed-grid">
      {labels.map((n, i) => (
        <Button variant="secondary" key={n} className={btn} onClick={() => apply((i % 3) / 2, Math.floor(i / 3) / 2)}>
          {ui(n)}
        </Button>
      ))}
    </div>
  );
}
export function Transform({
  value: t,
  change,
  size,
  source,
  pivot,
  onPivot,
}: {
  value: LayerTransform;
  change: (patch: Partial<LayerTransform>) => void;
  size: Dimensions;
  source: Dimensions;
  pivot?: Point;
  onPivot?: (p: Point) => void;
}) {
  const { width: w, height: h } = size;
  const { width: sw, height: sh } = source;
  const [chain, lock] = React.useState(false);
  const rotation = (delta: number) =>
    change({ rotation: ((t.rotation + delta + 540) % 360) - 180 });
  function scale(axis: "scaleX" | "scaleY", n: number) {
    change(chain ? { scaleX: n, scaleY: n } : { [axis]: n });
  }
  return (
    <>
      <div className="sb-line">
        <Field label="X" value={t.x} reset={0} onChange={(x) => change({ x })} />
        <Field label="Y" value={t.y} reset={0} onChange={(y) => change({ y })} />
      </div>
      <div className="sb-line">
        <Field
          label={phrase("Rotate")}
          value={t.rotation}
          min={-360}
          max={360}
          reset={0}
          onChange={(rotation) => change({ rotation })}
        />
        <Field
          label={phrase("Opacity %")}
          value={t.opacity * 100}
          min={0}
          max={100}
          reset={100}
          onChange={(v) => change({ opacity: v / 100 })}
        />
      </div>
      <div className="ed-row">
        <Button variant="secondary"
          className={btn}
          aria-label={phrase("Flip X")}
          title={phrase("Flip X")}
          aria-pressed={t.flipX}
          onClick={() => change({ flipX: !t.flipX })}
        >
          <FlipHorizontal />
        </Button>
        <Button variant="secondary"
          className={btn}
          aria-label={phrase("Flip Y")}
          title={phrase("Flip Y")}
          aria-pressed={t.flipY}
          onClick={() => change({ flipY: !t.flipY })}
        >
          <FlipVertical />
        </Button>
        <Button variant="secondary" className={btn} aria-label={phrase("Rotate left")} title="−90°" onClick={() => rotation(-90)}>
          <RotateCcw />
        </Button>
        <Button variant="secondary" className={btn} aria-label={phrase("Rotate right")} title="+90°" onClick={() => rotation(90)}>
          <RotateCw />
        </Button>
      </div>
      <div className="sb-line">
        {(["scaleX", "scaleY"] as const).map((k, i) => (
          <Field
            key={k}
            label={ui(i ? "Scale Y" : "Scale X")}
            value={t[k]}
            min={0.01}
            max={32}
            step={0.01}
            reset={1}
            onChange={(v) => scale(k, v)}
          />
        ))}
      </div>
      <label>
        <Checkbox  checked={chain} onCheckedChange={() => lock(!chain)} /> {phrase("Link scales")}
      </label>
      <div className="sb-line">
        <Field
          label={phrase("Width")}
          value={sw * t.scaleX}
          min={1}
          max={sw * 32}
          onChange={(v) => scale("scaleX", v / sw)}
        />
        <Field
          label={phrase("Height")}
          value={sh * t.scaleY}
          min={1}
          max={sh * 32}
          onChange={(v) => scale("scaleY", v / sh)}
        />
      </div>
      {pivot && onPivot ? (
        <>
          <h3>{phrase("Pivot")}</h3>
          <Anchors apply={(u, v) => onPivot({ x: u * w, y: v * h })} />
          <div className="sb-line">
            <Field
              label={phrase("Pivot X")}
              value={pivot.x}
              step={0.5}
              reset={w / 2}
              onChange={(x) => onPivot({ ...pivot, x })}
            />
            <Field
              label={phrase("Pivot Y")}
              value={pivot.y}
              step={0.5}
              reset={h / 2}
              onChange={(y) => onPivot({ ...pivot, y })}
            />
          </div>
        </>
      ) : (
        <>
          <label>
            {phrase("Fit layer")}
            <ChoiceField
              aria-label={phrase("Fit")}
              className="sb-field"
              value=""
              onValueChange={(nextValue) => {
                const fit = nextValue;
                const factor =
                  fit === "original"
                    ? 1
                    : fit === "fit"
                      ? Math.min(w / sw, h / sh)
                      : Math.max(w / sw, h / sh);
                change({
                  scaleX: fit === "stretch" ? w / sw : factor,
                  scaleY: fit === "stretch" ? h / sh : factor,
                });
              }}
            >
              <option disabled value="">
                {phrase("Choose size")}
              </option>
              <option value="fit">{phrase("Contain")}</option>
              <option value="fill">{phrase("Cover")}</option>
              <option value="original">{phrase("Original size")}</option>
              <option value="stretch">{phrase("Stretch")}</option>
            </ChoiceField>
          </label>
          <h3>{phrase("Align layer")}</h3>
          <Anchors
            apply={(u, v) =>
              change({
                x: (sw * t.scaleX) / 2 + u * (w - sw * t.scaleX),
                y: (sh * t.scaleY) / 2 + v * (h - sh * t.scaleY),
              })
            }
          />
        </>
      )}
      <Button variant="secondary"
        className={btn}
        onClick={() => change({ ...identity, ...(pivot ? {} : { x: w / 2, y: h / 2 }) })}
      >
        {phrase("Reset transform")}
      </Button>
    </>
  );
}

export function Boxes({
  shapes,
  change,
  kind,
  setKind,
  size,
  add,
  copy,
  paste,
}: {
  shapes: readonly CollisionShape[];
  change: (shapes: CollisionShape[]) => void;
  kind: CollisionShapeType;
  setKind: (v: CollisionShapeType) => void;
  size: Dimensions;
  add: (r: Rect) => void;
  copy: () => void;
  paste?: () => void;
}) {
  const kinds = ["hitbox", "hurtbox", "solid", "trigger"];
  const { width: w, height: h } = size;
  return (
    <>
      <h2>{phrase("Draw a box")}</h2>
      <p>{phrase("Drag on the frame or enter pixel bounds.")}</p>
      <label>
        {phrase("Type")}
        <ChoiceField
          className="sb-field"
          value={kind}
          onValueChange={(nextValue) => setKind(nextValue as CollisionShapeType)}
        >
          {kinds.map((n) => (
            <option key={n} value={n}>{ui(n)}</option>
          ))}
        </ChoiceField>
      </label>
      <Button variant="default"
        className={primary}
        onClick={() =>
          add({
            x: Math.floor(w / 4),
            y: Math.floor(h / 4),
            width: Math.ceil(w / 2),
            height: Math.ceil(h / 2),
          })
        }
      >
        {phrase("Add")} {ui(kind)}
      </Button>
      <div className="ed-row">
        <Button variant="secondary" className={btn} onClick={copy}>
          {phrase("Copy")}
        </Button>
        <Button variant="secondary" className={btn} disabled={!paste} onClick={paste}>
          {phrase("Paste")}
        </Button>
        <Button variant="secondary"
          className={btn}
          onClick={() =>
            change(
              shapes.map((s) => ({
                ...s,
                bounds: { ...s.bounds, x: w - s.bounds.x - s.bounds.width },
              })),
            )
          }
        >
          {phrase("Mirror")}
        </Button>
      </div>
      {shapes.map((s, i) => {
        const patch = (v: Partial<CollisionShape>) =>
          change(shapes.map((b) => (b === s ? { ...s, ...v } : b)));
        const bounds = s.bounds;
        return (
          <React.Fragment key={s.id}>
            <hr />
            <strong>
              {s.type} {i + 1}
            </strong>
            <NameField label={phrase("Tag")} value={s.tag || "body"} change={(tag) => patch({ tag })} />
            <ChoiceField
              className="sb-field"
              aria-label={phrase("Box type")}
              value={s.type}
              onValueChange={(nextValue) => patch({ type: nextValue as CollisionShapeType })}
            >
              {kinds.map((n) => (
                <option key={n} value={n}>{ui(n)}</option>
              ))}
            </ChoiceField>
            {(
              [
                ["x", "y"],
                ["width", "height"],
              ] as const
            ).map((pair) => (
              <div className="sb-line" key={pair[0]}>
                {pair.map((k) => (
                  <Field
                    label={ui(k)}
                    key={k}
                    value={bounds[k]}
                    min={k === "x" || k === "y" ? 0 : 1}
                    max={
                      {
                        x: w - bounds.width,
                        y: h - bounds.height,
                        width: w - bounds.x,
                        height: h - bounds.y,
                      }[k]
                    }
                    onChange={(n) => patch({ bounds: { ...bounds, [k]: n } })}
                  />
                ))}
              </div>
            ))}
            <Button variant="secondary" className={btn} onClick={() => change(shapes.filter((b) => b !== s))}>
              {phrase("Remove box")}
            </Button>
          </React.Fragment>
        );
      })}
    </>
  );
}
