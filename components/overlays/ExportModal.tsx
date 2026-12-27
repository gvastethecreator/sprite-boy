import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import { Checkbox } from "@/the-kit/components/ui/checkbox";
import { Textarea } from "@/the-kit/components/ui/textarea";
import React, { useState, useEffect } from "react";
import {
  X,
  Copy,
  Download,
  Code,
  FileImage,
  Layers,
  Film,
  Loader2,
} from "lucide-react";
import type { CodeFormat } from "../../types";
import { useProject } from "../../contexts/ProjectContext";
import { StudioDialog } from "../studio/StudioDialog";
import { SelectControl } from "../toolcraft";

interface ExportModalProps {
  onGenerateCode: (animId: string, scale: number, format: CodeFormat) => string;
  onExportPng: (includeGrid: boolean) => void;
  sequences?: readonly { id: string; name: string; celIds: readonly string[] }[];
  selectedSequenceId?: string;
  onExportZip: () => Promise<void>;
  onExportGif: (animId: string) => Promise<void>;
  onCopyCode: (code: string) => void;
}

const ExportModal: React.FC<ExportModalProps> = ({
  onGenerateCode,
  onExportPng,
  sequences,
  selectedSequenceId,
  onExportZip,
  onExportGif,
  onCopyCode,
}) => {
  const { exportModal, setExportModal, animations: legacyAnimations } = useProject();
  const { isOpen, type } = exportModal;
  const animations = type === "gif" && sequences ? sequences : legacyAnimations;
  const onClose = () => setExportModal({ ...exportModal, isOpen: false });
  const [pngGrid, setPngGrid] = useState(false);
  const [selectedAnimId, setSelectedAnimId] = useState<string>(selectedSequenceId ?? animations[0]?.id ?? "");
  const [codeScale, setCodeScale] = useState(1);
  const [codeFormat, setCodeFormat] = useState<CodeFormat>("json_generic");
  const [generatedSnippet, setGeneratedSnippet] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const resolvedAnimationId = animations.some(({ id }) => id === selectedAnimId)
    ? selectedAnimId
    : animations[0]?.id || "";

  useEffect(() => {
    if (type !== "code") return;
    setGeneratedSnippet(
      resolvedAnimationId ? onGenerateCode(resolvedAnimationId, codeScale, codeFormat) : "",
    );
  }, [type, resolvedAnimationId, codeScale, codeFormat, onGenerateCode]);

  const handleExportAction = async () => {
    if (type === "gif" && !resolvedAnimationId) return;
    setExportError(null);
    setIsProcessing(true);
    try {
      if (type === "zip") await onExportZip();
      else await onExportGif(resolvedAnimationId);
      onClose();
    } catch {
      setExportError(`${type === "zip" ? "ZIP" : "GIF"} export failed. Check the sequence and try again.`);
    } finally {
      setIsProcessing(false);
    }
  };

  const titles = {
    png: "Export Spritesheet",
    code: "Export Animation Data",
    zip: "Export Individual Frames",
    gif: "Export Animated GIF",
  };

  const Icons = {
    png: FileImage,
    code: Code,
    zip: Layers,
    gif: Film,
  };

  if (!isOpen || !type) return null;

  const Icon = Icons[type];

  return (
    <StudioDialog
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="studio-export-title"
      backdropClassName="items-center bg-background/80 pt-4"
      panelClassName="max-h-[90vh] max-w-2xl border-border shadow-sm"
    >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border bg-surface-elevated px-4 py-3 sm:px-6 sm:py-4">
          <h2 id="studio-export-title" className="flex min-w-0 items-center gap-3 text-sm font-bold text-foreground">
            <div className="shrink-0 rounded-lg bg-signal/20 p-1.5 text-signal-text">
              <Icon size={18} aria-hidden="true" />
            </div>
            <span className="truncate">{ui(titles[type])}</span>
          </h2>
          <Button variant="ghost"
            type="button"
            aria-label={phrase("Close export")}
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center"
          >
            <X size={20} aria-hidden="true" />
          </Button>
        </div>

        {/* Content */}
        <div className="custom-scrollbar overflow-y-auto bg-background p-4 sm:p-8">
          {/* PNG Mode */}
          {type === "png" && (
            <div className="space-y-6">
              <div className="rounded-xl border border-border/50 bg-secondary/30 p-4 sm:p-6">
                <label className="flex items-center gap-4 cursor-pointer">
                  <Checkbox

                    checked={pngGrid}
                    onCheckedChange={(checked) => setPngGrid(checked)}

                  />
                  <div>
                    <span className="text-sm font-bold text-foreground block">
                      {phrase("Include Grid Lines")}
                    </span>
                    <span className="text-xs text-muted-foreground block mt-0.5">
                      {phrase("Recommended for manual slicing or debugging.")}
                    </span>
                  </div>
                </label>
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
                <Button variant="ghost"
                  type="button"
                  onClick={onClose}
                  className="min-h-10 px-5 py-2.5 text-xs"
                >
                  {phrase("Cancel")}
                </Button>
                <Button variant="default" size="sm"
                  type="button"
                  onClick={() => {
                    onExportPng(pngGrid);
                    onClose();
                  }}
                  className=" flex min-h-10 items-center justify-center gap-2 px-6 py-2.5 text-xs "
                >
                  <Download size={16} aria-hidden="true" /> {phrase("Download Spritesheet")}
                </Button>
              </div>
            </div>
          )}

          {exportError ? (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive-text">
              {ui(exportError)}
            </p>
          ) : null}

          {/* ZIP Mode */}
          {type === "zip" && (
            <div className="space-y-6 text-center">
              <div className="w-20 h-20 bg-signal/10 rounded-3xl flex items-center justify-center border border-signal/20 mx-auto mb-4">
                <Layers size={40} className="text-signal-text" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-foreground">{phrase("PNG sequence (ZIP)")}</h3>
              </div>
              <div className="flex flex-col-reverse gap-2 pt-4 sm:flex-row sm:justify-center sm:gap-3">
                <Button variant="ghost" type="button" onClick={onClose} className="min-h-10 px-5 py-2.5 text-xs">
                  {phrase("Cancel")}
                </Button>
                <Button variant="default" size="sm"
                  type="button"
                  onClick={handleExportAction}
                  disabled={isProcessing}
                  className=" flex min-h-10 items-center justify-center gap-2 px-8 py-3 text-xs "
                >
                  <Layers size={16} aria-hidden="true" /> {phrase("Generate & Download ZIP")}
                </Button>
              </div>
            </div>
          )}

          {/* GIF Mode */}
          {type === "gif" && (
            <div className="space-y-6">
              <div className="space-y-4">
                <SelectControl
                  name="Sequence to encode"
                  value={resolvedAnimationId}
                  disabled={animations.length === 0}
                  options={animations.map((animation) => ({
                    label: `${animation.name} (${"celIds" in animation ? animation.celIds.length : animation.keyframes.length} frames)`,
                    value: animation.id,
                  }))}
                  onValueChange={setSelectedAnimId}
                />
                {animations.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{phrase("Create a sequence before exporting a GIF.")}</p>
                ) : null}
              </div>

              <div className="flex flex-col-reverse gap-2 pt-4 sm:flex-row sm:justify-end sm:gap-3">
                <Button variant="ghost" type="button" onClick={onClose} className="min-h-10 px-5 py-2.5 text-xs">
                  {phrase("Cancel")}
                </Button>
                <Button variant="ghost" size="sm"
                  type="button"
                  onClick={handleExportAction}
                  disabled={isProcessing || !resolvedAnimationId}
                  className="flex min-h-10 items-center justify-center gap-2 px-8 py-3 text-xs disabled:cursor-not-allowed disabled:opacity-50 "
                >
                  {isProcessing ? (
                    <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <Film size={16} aria-hidden="true" />
                  )}
                  {ui(isProcessing ? "Encoding…" : "Export GIF")}
                </Button>
              </div>
            </div>
          )}

          {/* Code Mode */}
          {type === "code" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <SelectControl
                  name="Animation"
                  value={resolvedAnimationId}
                  disabled={animations.length === 0}
                  options={animations.map((animation) => ({
                    label: animation.name,
                    value: animation.id,
                  }))}
                  onValueChange={setSelectedAnimId}
                />
                <SelectControl
                  name="Scale"
                  value={String(codeScale)}
                  options={[
                    { value: "1", label: "1x (Standard)" },
                    { value: "2", label: "2x (Retina)" },
                    { value: "4", label: "4x (HD)" },
                  ]}
                  onValueChange={(scale) => setCodeScale(Number(scale))}
                />
                <SelectControl
                  name="Format"
                  value={codeFormat}
                  options={[
                    { value: "json_generic", label: "Generic JSON" },
                    { value: "phaser", label: "Phaser 3" },
                    { value: "godot", label: "Godot Engine" },
                  ]}
                  onValueChange={(format) => setCodeFormat(format as CodeFormat)}
                />
              </div>

              {animations.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {phrase("Create a sequence before exporting animation data.")}
                </p>
              ) : null}

              <div className="relative group">
                <div className="absolute -inset-1 bg-gradient-to-r from-signal/20 to-signal/20 rounded-xl blur opacity-0 group-hover:opacity-100 transition-opacity"></div>
                <Textarea
                  aria-label={phrase("Generated animation data")}
                  readOnly
                  value={generatedSnippet}
                  className="w-full min-w-0"
                />
                <div className="absolute top-3 right-3 flex gap-2">
                  <Button variant="ghost"
                    type="button"
                    aria-label={phrase("Copy generated animation data")}
                    disabled={!generatedSnippet}
                    onClick={() => onCopyCode(generatedSnippet)}
                    className="p-2 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Copy size={14} aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
    </StudioDialog>
  );
};

export default ExportModal;
