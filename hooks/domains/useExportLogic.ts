import { useCallback } from "react";
import { AppMode, ProjectState, GridConfig, CodeFormat } from "../../types";
import { animationText, encodeGif, frameArchive } from "../../core/engine/animation";
import { hostDownloadFileName } from "../../utils/hostProjectPolicy";

interface ExportDeps {
  project: ProjectState;
  currentMode: AppMode;
  activeGrid: GridConfig;
  builderGrid: GridConfig;
  setIsLoading: (v: boolean) => void;
  setLoadingMessage: (v: string) => void;
  notify: (msg: string, type: "success" | "error" | "info") => void;
}

/** Handles ZIP, GIF, and code-generation exports. */
export function useExportLogic(deps: ExportDeps) {
  const { project, currentMode, activeGrid, builderGrid, setIsLoading, setLoadingMessage, notify } =
    deps;

  const handleExportZip = useCallback(
    async (canvasHandle: any) => {
      if (!canvasHandle) return;
      setIsLoading(true);
      setLoadingMessage("Packaging...");
      try {
        const content = await frameArchive(project.frames, (id) => canvasHandle.exportFrame(id));
        const url = URL.createObjectURL(content);
        const link = document.createElement("a");
        link.href = url;
        link.download = `package_${Date.now()}.zip`;
        link.click();
        URL.revokeObjectURL(url);
        notify("ZIP downloaded", "success");
      } catch {
        notify("Failed to create ZIP", "error");
      } finally {
        setIsLoading(false);
      }
    },
    [project.frames, setIsLoading, setLoadingMessage, notify],
  );

  const handleExportGif = useCallback(
    async (animId: string, canvasHandle: any) => {
      const anim = project.animations.find((a) => a.id === animId);
      if (!anim || anim.keyframes.length === 0 || !canvasHandle) return;
      setIsLoading(true);
      setLoadingMessage("Encoding GIF...");
      try {
        const image = await encodeGif(anim, project.frames, (id) => canvasHandle.exportFrame(id));
        const link = document.createElement("a");
        link.href = image;
        link.download = hostDownloadFileName(anim.name, "gif", "animation");
        link.click();
        notify("GIF Exported", "success");
      } catch {
        notify("GIF Generation Error", "error");
      } finally {
        setIsLoading(false);
      }
    },
    [project.animations, project.frames, setIsLoading, setLoadingMessage, notify],
  );

  const handleGenerateCode = useCallback(
    (animId: string, scale: number, format: CodeFormat): string => {
      const anim = project.animations.find((a) => a.id === animId);
      if (!anim) return "// Animation not found";
      const grid = currentMode === AppMode.BUILDER ? builderGrid : activeGrid;
      const w = project.imageMeta?.width || project.builderCanvas?.width || 512;
      const h = project.imageMeta?.height || project.builderCanvas?.height || 512;
      return animationText(anim, project.frames, grid, w, h, scale, format);
    },
    [
      project.animations,
      project.frames,
      project.imageMeta,
      project.builderCanvas,
      currentMode,
      builderGrid,
      activeGrid,
    ],
  );

  return { handleExportZip, handleExportGif, handleGenerateCode };
}
