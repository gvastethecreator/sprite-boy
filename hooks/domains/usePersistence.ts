import { useCallback } from "react";
import { AppMode, ProjectState, GridConfig, TemplateConfig, OnionSkinConfig } from "../../types";
import {
  hostDownloadFileName,
  parseLegacyProjectFile,
} from "../../utils/hostProjectPolicy";

interface PersistenceDeps {
  project: ProjectState;
  slicerGrid: GridConfig;
  builderGrid: GridConfig;
  templateConfig: TemplateConfig;
  onionSkin: OnionSkinConfig;
  currentMode: AppMode;
  setProject: (state: ProjectState | ((prev: ProjectState) => ProjectState)) => void;
  setSlicerGrid: (g: GridConfig) => void;
  setBuilderGrid: (g: GridConfig) => void;
  setTemplateConfig: (t: TemplateConfig) => void;
  setCurrentMode: (m: AppMode) => void;
  notify: (msg: string, type: "success" | "error" | "info") => void;
}

/** Project save (JSON download) and load (JSON file upload). */
export function usePersistence(deps: PersistenceDeps) {
  const {
    project,
    slicerGrid,
    builderGrid,
    templateConfig,
    onionSkin,
    currentMode,
    setProject,
    setSlicerGrid,
    setBuilderGrid,
    setTemplateConfig,
    setCurrentMode,
    notify,
  } = deps;

  const handleSaveProject = useCallback(() => {
    const data = JSON.stringify({
      project,
      ui: { slicerGrid, builderGrid, templateConfig, onionSkin, currentMode },
    });
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const base = hostDownloadFileName(
      project.imageMeta?.name || "studio",
      "json",
      "studio",
    ).replace(/\.json$/i, "");
    link.download = `project_${base}_${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    notify("Project saved", "success");
  }, [project, slicerGrid, builderGrid, templateConfig, onionSkin, currentMode, notify]);

  const handleLoadProject = useCallback(
    (file: File, beforeLoad?: (parsed: ReturnType<typeof parseLegacyProjectFile>) => Promise<void>): Promise<boolean> => new Promise((resolve) => {
      const reader = new FileReader();
      let settled = false;
      const finish = (loaded: boolean): void => {
        if (settled) return;
        settled = true;
        reader.onload = null;
        reader.onerror = null;
        reader.onabort = null;
        resolve(loaded);
      };
      const fail = (): void => {
        try {
          notify("Invalid file", "error");
        } finally {
          finish(false);
        }
      };
      reader.onerror = fail;
      reader.onabort = fail;
      reader.onload = async () => {
        try {
          const result = reader.result;
          if (typeof result !== "string") {
            fail();
            return;
          }
          const data: unknown = JSON.parse(result);
          const projectData = parseLegacyProjectFile(data);
          await beforeLoad?.(projectData);
          setProject(projectData.project);
          if (projectData.ui) {
            if (projectData.ui.slicerGrid) setSlicerGrid(projectData.ui.slicerGrid);
            if (projectData.ui.builderGrid) setBuilderGrid(projectData.ui.builderGrid);
            if (projectData.ui.templateConfig) setTemplateConfig(projectData.ui.templateConfig);
            if (projectData.ui.currentMode) setCurrentMode(projectData.ui.currentMode);
          }
          finish(true);
          try {
            notify("Project loaded", "success");
          } catch {
            // Feedback is best effort after the project transaction commits.
          }
        } catch {
          fail();
        }
      };
      try {
        reader.readAsText(file);
      } catch {
        fail();
      }
    }),
    [setProject, setSlicerGrid, setBuilderGrid, setTemplateConfig, setCurrentMode, notify],
  );

  return { handleSaveProject, handleLoadProject };
}
