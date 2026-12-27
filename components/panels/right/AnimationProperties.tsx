import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import React from "react";
import {
  Film,
  Layers,
  Crosshair,
  Copy,
  Trash2,
  RotateCw,
  Ghost,
  Maximize,
} from "lucide-react";
import { SpriteAnimation, Keyframe, OnionSkinConfig } from "../../../types";
import NumberControl from "../../common/NumberControl";
import { SectionHeader, Section, PropRow, TextInput, Checkbox } from "../../common/PanelComponents";

interface AnimationPropertiesProps {
  animation: SpriteAnimation;
  keyframeIndex: number | null;
  onUpdateAnim: (id: string, data: Partial<SpriteAnimation>) => void;
  onUpdateKeyframe?: (index: number, data: Partial<Keyframe>) => void;
  onDeleteKeyframe?: (index: number) => void;
  onDuplicateKeyframe?: (index: number) => void;
  onionSkin?: OnionSkinConfig;
  setOnionSkin?: (config: OnionSkinConfig) => void;
}

const ORIGINS = [
  { label: "TL", x: 0, y: 0 },
  { label: "T", x: 0.5, y: 0 },
  { label: "TR", x: 1, y: 0 },
  { label: "L", x: 0, y: 0.5 },
  { label: "C", x: 0.5, y: 0.5 },
  { label: "R", x: 1, y: 0.5 },
  { label: "BL", x: 0, y: 1 },
  { label: "B", x: 0.5, y: 1 },
  { label: "BR", x: 1, y: 1 },
];

const AnimationProperties: React.FC<AnimationPropertiesProps> = (props) => {
  const activeKf =
    props.keyframeIndex !== null ? props.animation.keyframes[props.keyframeIndex] : null;

  return (
    <>
      <SectionHeader title={phrase("Sequence")} icon={Film} />
      <Section>
        <PropRow label={phrase("Name")}>
          <TextInput
            value={props.animation.name}
            onChange={(e) => props.onUpdateAnim(props.animation.id, { name: e })}
          />
        </PropRow>
        <div className="h-1" />
        <NumberControl
          label={phrase("FPS")}
          value={props.animation.fps}
          onChange={(v) => props.onUpdateAnim(props.animation.id, { fps: v })}
          min={1}
          max={60}
          unit="FPS"
          slider
        />
        <Checkbox
          label={phrase("Loop Playback")}
          checked={props.animation.loop}
          onChange={(v) => props.onUpdateAnim(props.animation.id, { loop: v })}
        />
      </Section>

      {props.onionSkin && props.setOnionSkin && (
        <>
          <SectionHeader title={phrase("Onion skin")} icon={Layers} />
          <Section>
            <Checkbox
              label={phrase("Enable")}
              checked={props.onionSkin.enabled}
              onChange={(v) => props.setOnionSkin!({ ...props.onionSkin!, enabled: v })}
            />
            {props.onionSkin.enabled && (
              <NumberControl
                label={phrase("Opacity")}
                value={props.onionSkin.opacity}
                onChange={(v) => props.setOnionSkin!({ ...props.onionSkin!, opacity: v })}
                min={0}
                max={1}
                step={0.1}
                slider
              />
            )}
          </Section>
        </>
      )}

      <SectionHeader title={phrase("Keyframe")} icon={Crosshair} />
      <Section>
        {activeKf ? (
          <div className="space-y-6">
            {/* Transform Origin Quick Selector */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">
                {phrase("Transform Origin")}
              </label>
              <div className="grid grid-cols-3 gap-1 bg-background/20 p-1 rounded-lg border border-foreground/5">
                {ORIGINS.map((o) => (
                  <Button variant="default"
                    key={o.label}
                    onClick={() =>
                      props.onUpdateKeyframe?.(props.keyframeIndex!, { pivotX: o.x, pivotY: o.y })
                    }
                    className={`py-1 text-xs font-bold rounded transition-all ${activeKf.pivotX === o.x && activeKf.pivotY === o.y ? "bg-signal text-signal-foreground shadow-sm" : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"}`}
                  >
                    {ui(o.label)}
                  </Button>
                ))}
              </div>
            </div>

            {/* Pivot Controls */}
            <div className="grid grid-cols-2 gap-3">
              <NumberControl
                label={phrase("Pivot X")}
                value={activeKf.pivotX}
                onChange={(v) => props.onUpdateKeyframe?.(props.keyframeIndex!, { pivotX: v })}
                min={-2}
                max={2}
                step={0.01}
                labelClassName="w-12 text-xs"
              />
              <NumberControl
                label={phrase("Pivot Y")}
                value={activeKf.pivotY}
                onChange={(v) => props.onUpdateKeyframe?.(props.keyframeIndex!, { pivotY: v })}
                min={-2}
                max={2}
                step={0.01}
                labelClassName="w-12 text-xs"
              />
            </div>

            {/* Rotation & Alpha */}
            <div className="pt-4 border-t border-foreground/5 space-y-4">
              <NumberControl
                icon={RotateCw}
                label={phrase("Rotate")}
                value={activeKf.rotation || 0}
                onChange={(v) => props.onUpdateKeyframe?.(props.keyframeIndex!, { rotation: v })}
                min={-360}
                max={360}
                step={1}
                slider
                unit="°"
                labelClassName="w-12 text-xs"
              />
              <NumberControl
                icon={Ghost}
                label={phrase("Alpha")}
                value={activeKf.opacity ?? 1}
                onChange={(v) => props.onUpdateKeyframe?.(props.keyframeIndex!, { opacity: v })}
                min={0}
                max={1}
                step={0.05}
                slider
                labelClassName="w-12 text-xs"
              />
            </div>

            {/* Scale */}
            <div className="pt-4 border-t border-foreground/5 space-y-4">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                <Maximize size={12} /> {phrase("Scaling")}
              </label>
              <div className="grid grid-cols-2 gap-3">
                <NumberControl
                  label={phrase("Scale X")}
                  value={activeKf.scaleX ?? 1}
                  onChange={(v) => props.onUpdateKeyframe?.(props.keyframeIndex!, { scaleX: v })}
                  min={-10}
                  max={10}
                  step={0.1}
                  labelClassName="w-12 text-xs"
                />
                <NumberControl
                  label={phrase("Scale Y")}
                  value={activeKf.scaleY ?? 1}
                  onChange={(v) => props.onUpdateKeyframe?.(props.keyframeIndex!, { scaleY: v })}
                  min={-10}
                  max={10}
                  step={0.1}
                  labelClassName="w-12 text-xs"
                />
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-foreground/5 grid grid-cols-2 gap-3">
              <Button variant="secondary"
                onClick={() => props.onDuplicateKeyframe?.(props.keyframeIndex!)}
                className="py-2.5 text-xs flex items-center justify-center gap-2 btn-3d"
              >
                <Copy size={14} /> {phrase("Clone")}
              </Button>
              <Button variant="ghost"
                onClick={() => props.onDeleteKeyframe?.(props.keyframeIndex!)}
                className="py-2.5 text-xs text-destructive-text flex items-center justify-center gap-2 btn-3d"
              >
                <Trash2 size={14} /> {phrase("Delete")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="text-sm text-muted-foreground italic text-center py-10 opacity-40">
            {phrase("Select a keyframe in timeline")}
          </div>
        )}
      </Section>
    </>
  );
};

export default AnimationProperties;
