import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import { Film, Layers } from "lucide-react";
import { getAllAssets } from "../../utils/db";
import { libraryImage, saveFull } from "./editorActions";
import { reel } from "../../core/engine/reel";
import { Desk } from "./Desk";
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import CanvasArea, { type CanonicalRegionToolInteraction } from "../canvas/CanvasArea";
import ToastContainer from "../overlays/ToastContainer";
import CommandPalette from "../overlays/CommandPalette";
import { useKeyboardShortcuts } from "../../hooks/useKeyboardShortcuts";
import { useProject } from "../../contexts/ProjectContext";
import { useCanonicalProject } from "../../contexts/CanonicalProjectContext";
import {
  useJobStore,
  useStudioJobRetryAction,
  useStudioJobRunner,
} from "../../contexts/StudioStoreContext";
import { createJobCenterSummarySelector } from "../../core/stores";
import type { ProcessingRecipe, ProjectCommand, ProjectCommandBatch, StudioProject } from "../../core/project";
import { LazyMediabunnyVideoAdapter } from "../../core/media/lazyMediabunnyVideoAdapter";
import {
  createQueuedJob,
  retryJob as createRetryJob,
  type QueuedJobSnapshot,
  type TerminalJobSnapshot,
} from "../../core/processing";
import { useJobStoreSelector, useProjectStoreSelector } from "../../hooks/useStudioStoreSelector";
import {
  createStudioCommandRegistry,
  getLaneMount,
  getStudioWorkspace,
  resolveStudioWorkspaceState,
  type StudioCommandContext,
  type StudioCommandId,
  type StudioWorkspaceId,
} from "../../core/studio";
import {
  StudioDialog,
  StudioHeader,
  JobCenter,
  StudioPanel,
  StudioWorkspaceStateView,
  useStudioNavigation,
} from "../studio";
import { AppMode, CanvasHandle } from "../../types";
import SliceSourceDropzone from "../../features/slice/source/SliceSourceDropzone";
import SliceSourceActions from "../../features/slice/source/SliceSourceActions";
import SliceSourceResetDialog from "../../features/slice/source/SliceSourceResetDialog";
import {
  SliceSourceCanvasFrame,
  SliceSourcePreview,
} from "../../features/slice/source/SliceSourcePreview";
import { useSliceSourceSession } from "../../features/slice/source/useSourceSession";
import { isSliceSourceSignalAborted } from "../../hooks/useProjectController";
import type {
  SourceReadyMetadata,
  SourceSessionError,
  SourceSessionSnapshot,
} from "../../features/slice/source/sourceSession";
import {
  DEFAULT_SPRITE_DETECT,
  type SpriteDetectOptions,
  type StrayFragment,
} from "sprite-detect";
import {
  IRREGULAR_REGION_DONOR_DEFAULTS,
} from "../../core/processing/irregularRegionDetection";
import {
  adaptManualRegionIntentToProjectCommand,
} from "../../features/slice/irregular/manualRegionCommands";
import {
  adaptWandRegionIntentToProjectBatch,
} from "../../features/slice/irregular/wandRegionCommands";
import {
  createEmptyWandSelection,
  selectWandComponent,
  type WandSelectionMode,
  type WandSelectionSnapshot,
} from "../../features/slice/irregular/wandSelection";
import type {
  IrregularToolMode,
  ManualRegionDraft,
} from "../../features/slice/irregular/IrregularSliceTools";
import { browserRegionCrop, convertRegionToAsset } from "../../features/slice/assets";
import { useSliceGridController } from "../../features/slice/grid/useSliceGridController";
import {
  commitStagedGridResults,
  SliceResultsTray,
  useStagedGridResults,
  type StagedGridResultsSnapshot,
} from "../../features/slice/results";
import {
  importSliceSource,
  restoreCanonicalSliceSource,
} from "../../features/slice/source/importSliceSource";
import {
  clearDurableGridCommitUndo,
  durableGridCommitMatchesProject,
  readDurableGridCommitUndo,
  writeDurableGridCommitUndo,
  type DurableGridCommitUndo,
} from "../../features/slice/results/durableGridCommitUndo";
import { handoffRegionToCompose } from "../../core/engine/sliceToComposeHandoff";
import StudioWorkspaceErrorBoundary from "../studio/StudioWorkspaceErrorBoundary";
import { DUAL_ENGINE_FREEZE_ACTIVE } from "../../core/studio/dualEngineFreeze";
import {
  createVideoImportJobTask,
  type VideoImportJobResult,
  type VideoImportSelection,
} from "../../features/slice/video/videoImportJobTask";

const loadComposeWorkspace = () => import("../../features/compose/project/ComposeBootstrapWorkspace");
const loadComposeProperties = () => import("../../features/compose/canvasSettings/CompositionCanvasSettingsInspector");
const loadManual = () => import("./Manual");
const Manual = React.lazy(loadManual);
const loadAnimateWorkspace = () => import("../../features/animate/AnimateFrameWorkspace");
const loadCollisionWorkspace = () => import("../../features/collision/CollisionWorkspacePanel");
const loadLeftSidebar = () => import("./LeftSidebar");
const loadSliceProperties = () => import("../../features/slice/SlicePropertiesPanel");
const loadGridExport = () => import("../../features/slice/export/GridExportCenter");
const loadIrregularSliceTools = () => import("../../features/slice/irregular/IrregularSliceTools");
const loadSliceVideoImportPanel = () => import("../../features/slice/video/SliceVideoImportPanel");
const loadSettingsModal = () => import("../overlays/SettingsModal");
const loadHelpModal = () => import("../overlays/HelpModal");

const ComposeBootstrapWorkspace = React.lazy(loadComposeWorkspace);
const CompositionCanvasSettingsInspector = React.lazy(loadComposeProperties);
const AnimateFrameWorkspace = React.lazy(loadAnimateWorkspace);
const CollisionWorkspacePanel = React.lazy(loadCollisionWorkspace);
const LeftSidebar = React.lazy(loadLeftSidebar);
const SlicePropertiesPanel = React.lazy(loadSliceProperties);
const GridExportCenter = React.lazy(loadGridExport);
const IrregularSliceTools = React.lazy(loadIrregularSliceTools);
const SliceVideoImportPanel = React.lazy(loadSliceVideoImportPanel);
const SettingsModal = React.lazy(loadSettingsModal);
const HelpModal = React.lazy(loadHelpModal);

const LEGACY_MODE_BY_WORKSPACE = {
  slice: AppMode.BUILDER,
  compose: AppMode.BUILDER,
  animate: AppMode.ANIMATION,
  collision: AppMode.COLLISION,
  export: AppMode.TEMPLATE,
} as const satisfies Record<StudioWorkspaceId, AppMode>;

const VIDEO_IMPORT_TIMEOUT_MS = 30 * 60 * 1_000;
const ExportModal = React.lazy(() => import("../overlays/ExportModal"));

function isVideoImportFile(file: File): boolean {
  return file.type.startsWith("video/") || /\.(m4v|mkv|mov|mp4|webm)$/iu.test(file.name);
}

interface VideoImportRequest {
  readonly file: File;
  readonly selection: VideoImportSelection;
}

function newIrregularEntityId(prefix: string): string {
  try {
    if (typeof globalThis.crypto?.randomUUID === "function") return `${prefix}-${globalThis.crypto.randomUUID()}`;
  } catch {
    // Timestamp fallback remains local to this interaction.
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

interface StudioShellError {
  readonly workspaceId: StudioWorkspaceId;
  readonly commandId: StudioCommandId;
  readonly message: string;
}

const AppLayout: React.FC = () => {
  const controller = useProject();
  const canonical = useCanonicalProject();
  const canonicalProject = useProjectStoreSelector(canonical.store, (state) => state.project);
  const canonicalHistory = useSyncExternalStore(
    canonical.history.subscribe,
    canonical.history.getSnapshot,
    canonical.history.getSnapshot,
  );
  const {
    preferences,
    setPreferences,
    isSettingsOpen,
    setIsSettingsOpen,
    isHelpOpen,
    setIsHelpOpen,
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    currentMode,
    toasts,
    removeToast,
    slicerImage,
    frames,
    activeAnimationId,
    isPlaying,
    setIsPlaying,
    exportModal,
    setExportModal,
    selectedIndex,
    builderCanvas,
    undo,
    redo,
    canUndo,
    canRedo,
    handleUpdateFrame,
    handleStepFrame,
    handleGenerateCode,
    showToast,
    handleDeleteSelection,
    handleSetMode,
    clearLegacyCanvasInteractionState,
    handleUpload,
    handleLoadProject,
    handleSaveProject,
    handleNewProject,
    handleResetSliceSource,
    isLoading,
    loadingMessage,
    animations,
    sliceGridState,
    initializeSliceGridState,
    commitSliceGridState,
    isEyedropperActive,
    setIsEyedropperActive,
  } = controller;

  const canvasRef = useRef<CanvasHandle>(null);
  const workspaceContentRef = useRef<HTMLDivElement>(null);
  const assetInputRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);
  const replaceSourceTriggerRef = useRef<HTMLButtonElement>(null);
  const retrySourceTriggerRef = useRef<HTMLButtonElement>(null);
  const resetSourceTriggerRef = useRef<HTMLButtonElement>(null);
  const dropzoneBrowseButtonRef = useRef<HTMLButtonElement>(null);
  const sourcePickerReturnFocusRef = useRef<HTMLButtonElement | null>(null);
  const videoImportRestoreFocusRef = useRef<HTMLButtonElement | null>(null);
  const focusDropzoneAfterResetRef = useRef(false);
  const { mount, navigate: navigateRoute, navigateMount: navigate } = useStudioNavigation();
  // Lane steps without an editor yet fall back to Slice, the empty source view.
  const activeWorkspace: StudioWorkspaceId = mount ?? "slice";
  const [inspector,setInspector] = useState(false);
  const [precision,setPrecision] = useState(false);
  useEffect(()=>{setPrecision(false);setInspector(false)},[activeWorkspace]);
  const [isJobCenterOpen, setJobCenterOpen] = useState(false);
  const [studioError, setStudioError] = useState<StudioShellError | null>(null);
  const [isSourceCommitting, setSourceCommitting] = useState(false);
  const [isResetSourceDialogOpen, setResetSourceDialogOpen] = useState(false);
  const [committedSourceMetadata, setCommittedSourceMetadata] =
    useState<SourceReadyMetadata | null>(null);
  const [sliceGridSourceGeneration, setSliceGridSourceGeneration] = useState(0);
  const [sourceActionError, setSourceActionError] = useState<SourceSessionError | null>(null);
  const [videoImportFile, setVideoImportFile] = useState<File | null>(null);
  const [irregularToolMode, setIrregularToolMode] = useState<IrregularToolMode>("wand");
  const [wandMode, setWandMode] = useState<WandSelectionMode>("replace");
  const [wandAlphaThreshold, setWandAlphaThreshold] = useState(IRREGULAR_REGION_DONOR_DEFAULTS.alphaThreshold);
  const [wandConnectivity, setWandConnectivity] = useState<4 | 8>(IRREGULAR_REGION_DONOR_DEFAULTS.connectivity);
  const [wandSelection, setWandSelection] = useState<WandSelectionSnapshot>(() => createEmptyWandSelection());
  const [manualRegionDraft, setManualRegionDraft] = useState<ManualRegionDraft>({ x: 0, y: 0, width: 1, height: 1 });
  const [irregularRegionId, setIrregularRegionId] = useState<string | null>(
    () => canonicalProject.workspace.selectedRegionId ?? null,
  );
  const [spriteCount, setSpriteCount] = useState(0);
  const [spriteOptions, setSpriteOptions] = useState<SpriteDetectOptions>(DEFAULT_SPRITE_DETECT);
  const [spriteStrays, setSpriteStrays] = useState<readonly StrayFragment[] | null>(null);
  const [irregularBusy, setIrregularBusy] = useState(false);
  const [irregularError, setIrregularError] = useState<string | null>(null);
  const [canonicalSliceSourceId, setCanonicalSliceSourceId] = useState<string | null>(
    () => canonicalProject.workspace.selectedAssetId ?? null,
  );
  const [durableGridCommitUndo, setDurableGridCommitUndo] = useState<DurableGridCommitUndo | null>(
    () => readDurableGridCommitUndo(canonicalProject.id),
  );
  const sourceImportGenerationRef = useRef(0);
  const sourceCommitControllerRef = useRef<AbortController | null>(null);
  const canonicalNavigationProjectRef = useRef<string | null>(null);
  const canonicalSourceRestoreRef = useRef<string | null>(null);
  const [composeImportRequestToken, setComposeImportRequestToken] = useState(0);
  const [composeImportBusy, setComposeImportBusy] = useState(false);
  const videoAdapterRef = useRef<LazyMediabunnyVideoAdapter | null>(null);
  if (videoAdapterRef.current === null) videoAdapterRef.current = new LazyMediabunnyVideoAdapter();
  const videoImportRequestsRef = useRef(new Map<string, VideoImportRequest>());
  const {
    snapshot: sourceSessionSnapshot,
    select: selectSourceSession,
    retry: retrySourceSession,
    reset: resetSourceSession,
    getBlob: getSourceBlob,
  } = useSliceSourceSession();
  const handleUploadRef = useRef(handleUpload);
  handleUploadRef.current = handleUpload;
  const selectSourceSessionRef = useRef(selectSourceSession);
  selectSourceSessionRef.current = selectSourceSession;
  useEffect(() => {
    setCanonicalSliceSourceId(canonicalProject.workspace.selectedAssetId ?? null);
  }, [canonicalProject.workspace.selectedAssetId]);
  useEffect(() => {
    setWandSelection(createEmptyWandSelection());
    setSpriteStrays(null);
    setIrregularRegionId(canonicalProject.workspace.selectedRegionId ?? null);
    setIrregularError(null);
  }, [canonicalProject.workspace.selectedAssetId, canonicalProject.id]);
  useEffect(() => {
    if (!irregularRegionId) return;
    const selected = canonicalProject.regions[irregularRegionId];
    if (selected) setManualRegionDraft({ ...selected.bounds });
  }, [canonicalProject.regions, irregularRegionId]);
  useEffect(() => {
    setDurableGridCommitUndo(readDurableGridCommitUndo(canonicalProject.id));
  }, [canonicalProject.id]);
  const sliceGridSourceAssetId = canonicalSliceSourceId;
  // A workspace change checkpoints the project while its image is decoding.
  // Only changing source, project or workspace should cancel that decode.
  const restoringProject = canonical.persistenceState === "loading";
  const restoreUi = useRef({slicerImage,showToast});
  restoreUi.current = {slicerImage,showToast};

  useEffect(() => {
    const assetId = canonicalProject.workspace.selectedAssetId;
    if (activeWorkspace !== "slice" || restoringProject || !assetId ||
      sourceSessionSnapshot.status !== "idle" || canonicalSourceRestoreRef.current === assetId) return;
    canonicalSourceRestoreRef.current = assetId;
    const controller = new AbortController();
    const generation = ++sourceImportGenerationRef.current;
    void (async () => {
      try {
        const restored = await restoreCanonicalSliceSource({
          store: canonical.store,
          repository: canonical.assets,
          assetId,
          signal: controller.signal,
        });
        const file = new File([restored.blob], restored.asset.name, { type: restored.asset.mimeType });
        const snapshot = await selectSourceSessionRef.current(file, { signal: controller.signal });
        if (snapshot.status !== "ready") throw new Error("The saved source could not be decoded.");
        if (!restoreUi.current.slicerImage) await handleUploadRef.current(file, { signal: controller.signal });
        if (controller.signal.aborted || sourceImportGenerationRef.current !== generation) return;
        setCommittedSourceMetadata(snapshot.metadata);
        setCanonicalSliceSourceId(assetId);
        setSliceGridSourceGeneration((current) => current + 1);
      } catch (error) {
        if (!controller.signal.aborted) {
          restoreUi.current.showToast(error instanceof Error ? error.message : "The saved Slice source could not be restored.", "error");
        }
      }
    })();
    return () => {
      controller.abort();
      if (canonicalSourceRestoreRef.current === assetId) canonicalSourceRestoreRef.current = null;
    };
  }, [activeWorkspace, canonical.assets, restoringProject, canonical.store, canonicalProject.workspace.selectedAssetId]);
  const sliceGridController = useSliceGridController({
    generation: sliceGridSourceGeneration,
    committedMetadata: committedSourceMetadata,
    sessionSnapshot: sourceSessionSnapshot,
    legacyImage: slicerImage,
    persistedState: sliceGridState,
    sourceAssetId: sliceGridSourceAssetId,
    onInitializeState: initializeSliceGridState,
    onCommitState: commitSliceGridState,
  });
  const dispatchIrregularCommand = useCallback((command: ProjectCommand | ProjectCommandBatch, commandId: string): boolean => {
    const result = canonical.store.dispatch({
      command,
      metadata: {
        commandId,
        origin: "user",
        history: "record",
        issuedAt: new Date().toISOString(),
      },
    });
    if (!result.result.ok) {
      const message = result.result.diagnostics[0]?.message ?? "The irregular Region change was rejected.";
      setIrregularError(message);
      showToast(message, "error");
      return false;
    }
    setIrregularError(null);
    return true;
  }, [canonical.store, showToast]);
  const createWandRecipe = useCallback((sourceAssetId: string, componentId: string, timestamp: string): ProcessingRecipe => {
    const suffix = componentId.replace(/[^a-zA-Z0-9_-]/gu, "").slice(-48) || newIrregularEntityId("wand");
    const project = canonical.store.getSnapshot().project as StudioProject;
    let id = `recipe-wand-${suffix}`;
    if (project.processingRecipes[id]) id = newIrregularEntityId("recipe-wand");
    return {
      id,
      name: "Magic wand region",
      kind: "grid-split",
      version: 1,
      sourceAssetId,
      layout: { mode: "auto" },
      crop: { threshold: 0, padding: 0 },
      chroma: { enabled: false, color: "#000000", tolerance: 0, smoothness: 0, spill: 0 },
      pixel: { enabled: false, size: 1, quantize: false, colors: 2 },
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  }, [canonical.store]);
  const handleWandSeed = useCallback((seed: { readonly x: number; readonly y: number }, pixels: Uint8ClampedArray): void => {
    const sourceAssetId = canonicalSliceSourceId;
    const dimensions = sliceGridController.sourceDimensions;
    if (!sourceAssetId || !dimensions) return;
    try {
      const transition = selectWandComponent(wandSelection, {
        sourceAssetId,
        pixels,
        width: dimensions.width,
        height: dimensions.height,
        seed,
        mode: wandMode,
        options: {
          ...IRREGULAR_REGION_DONOR_DEFAULTS,
          alphaThreshold: wandAlphaThreshold,
          connectivity: wandConnectivity,
        },
      });
      if (!transition.intent) {
        setWandSelection(transition.selection);
        return;
      }
      const timestamp = new Date().toISOString();
      const command = adaptWandRegionIntentToProjectBatch(
        transition.intent,
        { regions: canonical.store.getSnapshot().project.regions },
        {
          add: (component) => {
            const recipe = createWandRecipe(sourceAssetId, component.id, timestamp);
            const regionId = newIrregularEntityId("region-wand");
            return {
              type: "regions.commitRecipe",
              recipe,
              regions: [{
                id: regionId,
                assetId: sourceAssetId,
                bounds: { ...component.bounds },
                createdAt: timestamp,
                updatedAt: timestamp,
                provenance: { source: "wand", sourceId: component.id, importedAt: timestamp },
              }],
            };
          },
        },
      );
      if (dispatchIrregularCommand(command, `wand-region:${sourceAssetId}`)) {
        setWandSelection(transition.selection);
        const added = transition.intent.operations.find((operation) => operation.type === "add");
        if (added) setManualRegionDraft({ ...added.component.bounds });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "The wand selection could not be applied.";
      setIrregularError(message);
      showToast(message, "error");
    }
  }, [canonical.store, canonicalSliceSourceId, createWandRecipe, dispatchIrregularCommand, showToast, sliceGridController.sourceDimensions, wandAlphaThreshold, wandConnectivity, wandMode, wandSelection]);
  const clearWandSelection = useCallback((): void => {
    setWandSelection(createEmptyWandSelection());
    setIrregularError(null);
  }, []);
  const createManualRegion = useCallback((bounds: ManualRegionDraft = manualRegionDraft): void => {
    const sourceAssetId = canonicalSliceSourceId;
    if (!sourceAssetId) return;
    const timestamp = new Date().toISOString();
    const regionId = newIrregularEntityId("region-manual");
    try {
      const command = adaptManualRegionIntentToProjectCommand(canonical.store.getSnapshot().project, {
        type: "create",
        regionId,
        sourceAssetId,
        bounds,
        timestamp,
      });
      const canonicalCommand = command?.type === "region.create"
        ? {
          ...command,
          region: {
            ...command.region,
            provenance: { source: "manual", importedAt: timestamp },
          },
        }
        : command;
      if (canonicalCommand && dispatchIrregularCommand(canonicalCommand, `manual-region-create:${regionId}`)) {
        setIrregularRegionId(regionId);
        setManualRegionDraft(bounds);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "The manual Region could not be created.";
      setIrregularError(message);
      showToast(message, "error");
    }
  }, [canonical.store, canonicalSliceSourceId, dispatchIrregularCommand, manualRegionDraft, showToast]);
  const commitManualRegionBounds = useCallback((regionId: string, bounds: ManualRegionDraft): boolean => {
    try {
      const command = adaptManualRegionIntentToProjectCommand(canonical.store.getSnapshot().project, {
        type: "resize", regionId, bounds,
      });
      if (command && !dispatchIrregularCommand(command, `manual-region-resize:${regionId}`)) return false;
      setIrregularRegionId(regionId);
      setManualRegionDraft({ ...bounds });
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : "The Region bounds could not be applied.";
      setIrregularError(message);
      showToast(message, "error");
      return false;
    }
  }, [canonical.store, dispatchIrregularCommand, showToast]);
  const applyManualRegion = useCallback((): void => {
    if (!irregularRegionId) return;
    commitManualRegionBounds(irregularRegionId, manualRegionDraft);
  }, [commitManualRegionBounds, irregularRegionId, manualRegionDraft]);
  const deleteManualRegion = useCallback((): void => {
    if (!irregularRegionId) return;
    try {
      const command = adaptManualRegionIntentToProjectCommand(canonical.store.getSnapshot().project, { type: "delete", regionId: irregularRegionId });
      if (command && dispatchIrregularCommand(command, `manual-region-delete:${irregularRegionId}`)) setIrregularRegionId(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "The Region could not be deleted.";
      setIrregularError(message);
      showToast(message, "error");
    }
  }, [canonical.store, dispatchIrregularCommand, irregularRegionId, showToast]);
  const duplicateManualRegion = useCallback((): void => {
    const project = canonical.store.getSnapshot().project;
    const region = irregularRegionId ? project.regions[irregularRegionId] : undefined;
    if (!region) return;
    createManualRegion({ ...region.bounds });
  }, [canonical.store, createManualRegion, irregularRegionId]);
  const toggleManualRegionHidden = useCallback((): void => {
    const project = canonical.store.getSnapshot().project;
    const region = irregularRegionId ? project.regions[irregularRegionId] : undefined;
    if (!region) return;
    dispatchIrregularCommand({
      type: "region.update",
      regionId: region.id,
      patch: { hidden: !region.hidden, updatedAt: new Date().toISOString() },
    }, `manual-region-hidden:${region.id}`);
  }, [canonical.store, dispatchIrregularCommand, irregularRegionId]);
  const convertManualRegionToAsset = useCallback(async (): Promise<void> => {
    if (!irregularRegionId) return;
    setIrregularBusy(true);
    try {
      const result = await convertRegionToAsset(
        { store: canonical.store, repository: canonical.assets, cropper: browserRegionCrop },
        {
          regionId: irregularRegionId,
          name: `Region ${irregularRegionId}`,
          timestamp: new Date().toISOString(),
          grid: { marginX: 0, marginY: 0, gapX: 0, gapY: 0 },
        },
      );
      showToast(result.reused ? "Region Asset already exists." : "Region converted to Asset.", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "The Region could not be converted to an Asset.";
      setIrregularError(message);
      showToast(message, "error");
    } finally {
      setIrregularBusy(false);
    }
  }, [canonical.assets, canonical.store, irregularRegionId, showToast]);
  const detectSpriteRegions = useCallback(async (): Promise<void> => {
    const sourceAssetId = canonicalSliceSourceId;
    const dimensions = sliceGridController.sourceDimensions;
    if (!sourceAssetId || !dimensions || !slicerImage) return;
    setIrregularBusy(true);
    try {
      const { buildSpriteRegionBatch } = await import("../../features/slice/irregular/spriteDetection");
      const { batch, spriteCount: created, strays } = await buildSpriteRegionBatch({
        imageSrc: slicerImage.src,
        width: dimensions.width,
        height: dimensions.height,
        sourceAssetId,
        count: spriteCount,
        options: spriteOptions,
        getProject: () => canonical.store.getSnapshot().project,
        newRegionId: () => newIrregularEntityId("region-sprite"),
      });
      if (dispatchIrregularCommand(batch, `sprite-detect:${sourceAssetId}`)) {
        setSpriteStrays(strays);
        setIrregularRegionId(null);
        showToast(`${created} sprite Regions created.`, "success");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "The sprites could not be detected.";
      setIrregularError(message);
      showToast(message, "error");
    } finally {
      setIrregularBusy(false);
    }
  }, [canonical.store, canonicalSliceSourceId, dispatchIrregularCommand, showToast, slicerImage, sliceGridController.sourceDimensions, spriteCount, spriteOptions]);
  const handleManualCanvasCommit = useCallback((bounds: ManualRegionDraft): void => {
    setManualRegionDraft(bounds);
    createManualRegion(bounds);
  }, [createManualRegion]);
  const selectManualRegion = useCallback((regionId: string): void => {
    setIrregularRegionId(regionId);
    const region = canonical.store.getSnapshot().project.regions[regionId];
    if (region) setManualRegionDraft({ ...region.bounds });
  }, [canonical.store]);
  const manualOverlayRegions = useMemo(() => {
    if (!canonicalSliceSourceId) return [];
    return canonicalProject.rootOrder.regionIds
      .map((regionId) => canonicalProject.regions[regionId])
      .filter((region): region is NonNullable<typeof region> => Boolean(region) && region.assetId === canonicalSliceSourceId)
      .map((region) => ({
        id: region.id,
        ...(region.name ? { name: region.name } : {}),
        bounds: region.bounds,
        ...(region.hidden === undefined ? {} : { hidden: region.hidden }),
      }));
  }, [canonicalProject.regions, canonicalProject.rootOrder.regionIds, canonicalSliceSourceId]);
  const canonicalRegionTool = useMemo<CanonicalRegionToolInteraction | null>(() => {
    if (activeWorkspace !== "slice" || !sliceGridController.sourceDimensions) return null;
    return {
      // Detected sprites are plain Regions, so the Sprites tab edits them like Manual.
      mode: irregularToolMode === "sprites" ? "manual" : irregularToolMode,
      sourceWidth: sliceGridController.sourceDimensions.width,
      sourceHeight: sliceGridController.sourceDimensions.height,
      regions: manualOverlayRegions,
      selectedRegionId: irregularRegionId,
      onWandSeed: handleWandSeed,
      onManualCommit: handleManualCanvasCommit,
      onManualBoundsCommit: commitManualRegionBounds,
      onSelectRegion: selectManualRegion,
      onCancel: clearWandSelection,
    };
  }, [activeWorkspace, clearWandSelection, commitManualRegionBounds, handleManualCanvasCommit, handleWandSeed, irregularRegionId, irregularToolMode, manualOverlayRegions, selectManualRegion, sliceGridController.sourceDimensions]);
  const sliceCommitBusyRef = useRef(false);
  const sliceCommitControllerRef = useRef<AbortController | null>(null);
  const sliceCommitProjectIdRef = useRef<string | null>(null);
  const cancelSliceCommit = useCallback((): void => {
    sliceCommitControllerRef.current?.abort();
    sliceCommitControllerRef.current = null;
    sliceCommitProjectIdRef.current = null;
  }, []);
  const commitSliceResults = useCallback(async (staged: StagedGridResultsSnapshot): Promise<boolean> => {
    if (sliceCommitBusyRef.current) return false;
    const sourceAssetId = canonicalSliceSourceId;
    if (!sourceAssetId) {
      showToast("Import and validate a canonical source before committing slices.", "error");
      return false;
    }
    sliceCommitBusyRef.current = true;
    const commitController = new AbortController();
    const commitProjectId = canonical.store.getSnapshot().project.id;
    sliceCommitControllerRef.current = commitController;
    sliceCommitProjectIdRef.current = commitProjectId;
    try {
      const committed = await commitStagedGridResults({
        store: canonical.store,
        repository: canonical.assets,
        staged,
        sourceAssetId,
        name: slicerImage?.name ?? "slice",
        signal: commitController.signal,
      });
      if (commitController.signal.aborted || canonical.store.getSnapshot().project.id !== commitProjectId) return false;
      await canonical.saveProject();
      if (commitController.signal.aborted || canonical.store.getSnapshot().project.id !== commitProjectId) return false;
      writeDurableGridCommitUndo(committed, commitProjectId);
      setDurableGridCommitUndo(readDurableGridCommitUndo(canonical.store.getSnapshot().project.id));
      showToast(`${committed.regions.length} slices committed to the project.`, "success");
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Slices could not be committed.";
      showToast(message, "error");
      return false;
    } finally {
      sliceCommitBusyRef.current = false;
      if (sliceCommitControllerRef.current === commitController) {
        sliceCommitControllerRef.current = null;
        sliceCommitProjectIdRef.current = null;
      }
    }
  }, [canonical, canonicalSliceSourceId, showToast, slicerImage?.name]);
  useEffect(() => {
    if (sliceCommitProjectIdRef.current && sliceCommitProjectIdRef.current !== canonicalProject.id) {
      cancelSliceCommit();
    }
  }, [cancelSliceCommit, canonicalProject.id]);
  const openGridRegionInCompose = useCallback((regionId: string): void => {
    void DUAL_ENGINE_FREEZE_ACTIVE;
    const result = handoffRegionToCompose(canonical.store, {
      regionId,
      commandId: `grid-compose-${regionId}`,
      issuedAt: new Date().toISOString(),
    });
    if (!result.ok) {
      showToast(result.message, "error");
      return;
    }
    // Compose layers own the Region source, while Slice keeps the canonical
    // sheet selected so durable Grid undo/source restoration survives a
    // round-trip through another workspace.
    const sourceAssetId = canonicalSliceSourceId;
    if (sourceAssetId && canonical.store.getSnapshot().project.workspace.selectedAssetId !== sourceAssetId) {
      canonical.store.dispatch({
        command: { type: "workspace.update", patch: { selectedAssetId: sourceAssetId } },
        metadata: {
          commandId: `grid-compose-source:${regionId}`,
          origin: "user",
          history: "ignore",
          issuedAt: new Date().toISOString(),
        },
      });
    }
    canonical.setActiveWorkspace("compose");
    navigate("compose");
    showToast("Region opened in Compose.", "success");
  }, [canonical, navigate, showToast]);
  const sliceResultsController = useStagedGridResults({
    sourceSnapshot: sourceSessionSnapshot,
    recipe: sliceGridController.recipe,
    requiredSourceAssetId: canonicalSliceSourceId,
    commit: commitSliceResults,
  });
  const canonicalSliceSourceAvailable = sliceGridController.sourceDimensions !== null;
  const exportSlices = activeWorkspace === "export" &&
    (canonicalSliceSourceAvailable || canonicalProject.rootOrder.regionIds.length > 0);
  const canonicalCanvasOwnership =
    activeWorkspace === "slice" || exportSlices;
  const jobStore = useJobStore();
  const jobRunner = useStudioJobRunner();
  const injectedRetryJob = useStudioJobRetryAction();
  const selectJobSummary = useMemo(createJobCenterSummarySelector, []);
  const jobSummary = useJobStoreSelector(jobStore, selectJobSummary);
  const hasWorkspace = !!slicerImage || !!builderCanvas;
  const canonicalCompositionId = canonicalProject.workspace.selectedCompositionId;
  const canonicalComposition = canonicalCompositionId
    ? canonicalProject.compositions[canonicalCompositionId]
    : undefined;
  const canonicalSequenceAvailable = canonicalProject.rootOrder.sequenceIds.some(
    (id) => canonicalProject.sequences[id]?.celIds.some((celId) => canonicalProject.cels[celId]),
  );
  const selectedSequenceId = canonicalProject.workspace.selectedSequenceId
    ?? canonicalProject.rootOrder.sequenceIds.at(-1);

  async function exportSequence(format: "ZIP" | "GIF", id = selectedSequenceId) {
    const { project, revision } = canonical.store.getSnapshot();
    const sequence = id ? project.sequences[id] : undefined;
    if (!sequence?.celIds.length) throw new Error("Select a sequence with frames.");
    const { downloadReel } = await import("./downloadReel");
    await downloadReel(format, project, canonical.assets, revision, reel(project, sequence), 0);
    showToast(format === "ZIP" ? "ZIP downloaded" : "GIF Exported", "success");
  }

  const showToolsPanel = activeWorkspace === "slice" && hasWorkspace;
  const showPropertiesPanel = (
    (activeWorkspace === "slice" && hasWorkspace)
    || (activeWorkspace === "compose" && Boolean(canonicalComposition))
  );
  const showComposeProperties = activeWorkspace === "compose" && Boolean(canonicalComposition);
  const activeWorkspaceDefinition = getStudioWorkspace(activeWorkspace);


  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void Promise.allSettled([
        loadManual(),
        loadComposeWorkspace(),
        loadComposeProperties(),
        loadAnimateWorkspace(),
        loadCollisionWorkspace(),
        loadLeftSidebar(),
        loadSliceProperties(),
        loadGridExport(),
        loadIrregularSliceTools(),
        loadSliceVideoImportPanel(),
        loadSettingsModal(),
        loadHelpModal(),
      ]);
    }, 1_000);
    return () => window.clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    if (canonical.persistenceState === "loading") return;
    if (canonicalNavigationProjectRef.current !== canonicalProject.id) {
      canonicalNavigationProjectRef.current = canonicalProject.id;
      const restored = canonicalProject.workspace.activeWorkspace;
      if (restored && restored !== "assets" && restored !== activeWorkspace) navigate(restored);
      return;
    }
    if (canonicalProject.workspace.activeWorkspace === activeWorkspace) return;
    const timeoutId = window.setTimeout(() => {
      const current = canonical.store.getSnapshot().project.workspace.activeWorkspace;
      if (current !== activeWorkspace) canonical.setActiveWorkspace(activeWorkspace);
    }, 100);
    return () => window.clearTimeout(timeoutId);
  }, [
    activeWorkspace,
    canonical,
    canonical.persistenceState,
    canonicalProject.id,
    canonicalProject.workspace.activeWorkspace,
    navigate,
  ]);

  useEffect(() => {
    if (canonicalCanvasOwnership) clearLegacyCanvasInteractionState();
  }, [canonicalCanvasOwnership, clearLegacyCanvasInteractionState]);

  useEffect(() => {
    if (activeWorkspace === "animate" && !canonicalSequenceAvailable) return;
    const legacyMode = LEGACY_MODE_BY_WORKSPACE[activeWorkspace];
    if (currentMode !== legacyMode) handleSetMode(legacyMode);
  }, [activeWorkspace, canonicalSequenceAvailable, currentMode, handleSetMode]);

  useEffect(() => {
    setStudioError(null);
  }, [activeWorkspace]);

  useEffect(() => {
    setIsSettingsOpen(false);
    setIsHelpOpen(false);
    setIsCommandPaletteOpen(false);
  }, [activeWorkspace]);

  useEffect(() => {
    workspaceContentRef.current?.focus({ preventScroll: true });
  }, [activeWorkspace]);

  const cancelSourceCommit = useCallback((): void => {
    sourceCommitControllerRef.current?.abort();
    sourceCommitControllerRef.current = null;
    setSourceCommitting(false);
  }, []);

  const restoreSourcePickerFocus = useCallback((): void => {
    const target = sourcePickerReturnFocusRef.current;
    sourcePickerReturnFocusRef.current = null;
    queueMicrotask(() => target?.focus({ preventScroll: true }));
  }, []);

  const canonicalSliceHistoryOwned = activeWorkspace === "slice" && canonicalSliceSourceId !== null;
  const canonicalHistoryOwned = activeWorkspace !== "slice" || canonicalSliceHistoryOwned;
  const canonicalCanUndo = canonicalHistory.undoEntries.length > 0;
  const canonicalCanRedo = canonicalHistory.redoEntries.length > 0;
  const durableGridCommitAvailable = canonicalSliceHistoryOwned &&
    durableGridCommitMatchesProject(canonicalProject as unknown as StudioProject, durableGridCommitUndo);

  const undoCanonical = useCallback(async (): Promise<void> => {
    if (canonicalCanUndo) {
      canonical.history.undo();
      return;
    }
    if (!durableGridCommitAvailable || !durableGridCommitUndo) return;
    const commands = [
      ...[...durableGridCommitUndo.regionIds].reverse().map((regionId) => ({
        type: "region.remove" as const,
        regionId,
        policy: "reject" as const,
      })),
      ...[...durableGridCommitUndo.derivedAssetIds].reverse().map((assetId) => ({
        type: "asset.remove" as const,
        assetId,
        policy: "reject" as const,
      })),
      {
        type: "processingRecipe.remove" as const,
        recipeId: durableGridCommitUndo.recipeId,
        policy: "reject" as const,
      },
    ];
    const result = canonical.store.dispatch({
      command: { type: "command.batch", commands },
      metadata: {
        commandId: `grid-undo-${durableGridCommitUndo.recipeId}`,
        origin: "user",
        history: "ignore",
        issuedAt: new Date().toISOString(),
      },
    });
    if (!result.result.ok) {
      showToast("The saved Grid commit could not be undone.", "error");
      return;
    }
    try {
      await canonical.saveProject();
      clearDurableGridCommitUndo(canonical.store.getSnapshot().project.id);
      setDurableGridCommitUndo(null);
      showToast("Grid commit undone.", "success");
    } catch {
      showToast("The Grid undo is staged but could not be saved.", "error");
    }
  }, [canonical, canonicalCanUndo, durableGridCommitAvailable, durableGridCommitUndo, showToast]);

  const openSourcePicker = useCallback((trigger: HTMLButtonElement | null): void => {
    sourcePickerReturnFocusRef.current = trigger;
    assetInputRef.current?.click();
  }, []);

  const clearSourceWorkflow = useCallback((): void => {
    sourceImportGenerationRef.current += 1;
    setSliceGridSourceGeneration((generation) => generation + 1);
    cancelSliceCommit();
    cancelSourceCommit();
    resetSourceSession();
    setCommittedSourceMetadata(null);
    setSourceActionError(null);
  }, [cancelSliceCommit, cancelSourceCommit, resetSourceSession]);

  /** Clear the persisted Slice selection while retaining the asset library entry. */
  const clearCanonicalSliceSourceSelection = useCallback((): boolean => {
    const selectedAssetId = canonical.store.getSnapshot().project.workspace.selectedAssetId;
    if (!selectedAssetId) {
      setCanonicalSliceSourceId(null);
      return true;
    }
    const result = canonical.store.dispatch({
      command: { type: "workspace.update", patch: { selectedAssetId: undefined } },
      metadata: {
        commandId: `slice-source-reset-selection:${selectedAssetId}`,
        origin: "user",
        history: "ignore",
        issuedAt: new Date().toISOString(),
      },
    });
    if (!result.result.ok) {
      showToast("The Slice source selection could not be cleared.", "error");
      return false;
    }
    setCanonicalSliceSourceId(null);
    return true;
  }, [canonical.store, showToast]);

  const commandRegistry = useMemo(() => createStudioCommandRegistry({
    newProject: async () => {
      setResetSourceDialogOpen(false);
      clearSourceWorkflow();
      setPrecision(false);
      await canonical.createProject();
      handleNewProject();
      canonical.setActiveWorkspace("slice");
      navigate("slice");
    },
    openProject: () => projectInputRef.current?.click(),
    saveProject: async () => {
      await saveFull(canonical.store.getSnapshot().project,canonical.assets);
      await canonical.saveProject();
    },
    importAsset: () => {
      if (activeWorkspace === "compose") {
        setComposeImportRequestToken((current) => current + 1);
      } else {
        assetInputRef.current?.click();
      }
    },
    undo: () => {
      if (canonicalHistoryOwned) void undoCanonical();
      else undo();
    },
    redo: () => {
      if (canonicalHistoryOwned) canonical.history.redo();
      else redo();
    },
    openRoute: (route) => {
      setPrecision(false);
      const target = getLaneMount(route) ?? "slice";
      const targetOwnsCanonicalCanvas = target === "slice" ||
        (target === "export" && canonicalSliceSourceAvailable);
      if (targetOwnsCanonicalCanvas) clearLegacyCanvasInteractionState();
      if (target !== "animate" || canonicalSequenceAvailable) {
        handleSetMode(LEGACY_MODE_BY_WORKSPACE[target]);
      }
      navigateRoute(route);
    },
    resetCanvas: () => canvasRef.current?.resetView(),
    openCommandPalette: () => setIsCommandPaletteOpen(true),
    openPreferences: () => setIsSettingsOpen(true),
    openHelp: () => setIsHelpOpen(true),
  }), [
    activeWorkspace,
    canonical,
    handleNewProject,
    handleSaveProject,
    handleSetMode,
    navigate,
    redo,
    setIsCommandPaletteOpen,
    setIsHelpOpen,
    setIsSettingsOpen,
    undo,
    clearSourceWorkflow,
    clearLegacyCanvasInteractionState,
    canonicalSliceSourceAvailable,
    canonicalHistoryOwned,
    undoCanonical,
  ]);

  const sourceSessionBusy = sourceSessionSnapshot.status === "validating" ||
    sourceSessionSnapshot.status === "decoding" || isSourceCommitting;

  const commandContext = useMemo<StudioCommandContext>(() => ({
    projectAvailable: true,
    projectOpenAvailable: true,
    busy: isLoading || sourceSessionBusy || composeImportBusy
      || canonical.persistenceState === "loading"
      || canonical.persistenceState === "saving",
    canUndo: canonicalHistoryOwned ? (canonicalCanUndo || durableGridCommitAvailable) : canUndo,
    canRedo: canonicalHistoryOwned ? canonicalCanRedo : canRedo,
    canvasAvailable: activeWorkspace === "compose"
      ? Boolean(canonicalComposition)
      : activeWorkspace === "animate"
        ? canonicalSequenceAvailable
        : hasWorkspace,
  }), [
    activeWorkspace,
    canRedo,
    canUndo,
    canonical.persistenceState,
    canonicalCanRedo,
    canonicalCanUndo,
    durableGridCommitAvailable,
    canonicalHistoryOwned,
    canonicalComposition,
    canonicalSequenceAvailable,
    composeImportBusy,
    hasWorkspace,
    isLoading,
    sourceSessionBusy,
  ]);

  const workspaceState = useMemo(() => resolveStudioWorkspaceState({
    workspaceId: activeWorkspace,
    availability: {
      sourceAvailable: !!slicerImage || exportSlices,
      compositionAvailable: !!builderCanvas,
      frameCount: frames.length,
      animationCount: animations.length,
    },
    loading: isLoading,
    loadingMessage,
    failure: studioError?.workspaceId === activeWorkspace
      ? { message: studioError.message, retryCommandId: studioError.commandId }
      : null,
  }), [
    activeWorkspace,
    animations.length,
    builderCanvas,
    exportSlices,
    frames.length,
    isLoading,
    loadingMessage,
    slicerImage,
    studioError,
  ]);

  useEffect(() => {
    if (workspaceState.kind === "ready") {
      workspaceContentRef.current?.focus({ preventScroll: true });
    }
  }, [workspaceState.kind]);

  useEffect(() => () => {
    sourceImportGenerationRef.current += 1;
    cancelSliceCommit();
    sourceCommitControllerRef.current?.abort();
    sourceCommitControllerRef.current = null;
  }, [cancelSliceCommit]);

  useEffect(() => {
    const input = assetInputRef.current;
    if (!input) return;
    // React does not expose the native file-input `cancel` event.  Keep the
    // keyboard return path explicit for every OS picker cancellation route.
    input.addEventListener("cancel", restoreSourcePickerFocus);
    return () => input.removeEventListener("cancel", restoreSourcePickerFocus);
  }, [restoreSourcePickerFocus]);

  const executeCommand = useCallback((commandId: StudioCommandId) => {
    void commandRegistry.execute(commandId, commandContext)
      .then((result) => {
        if (result.status !== "executed") return;
        setStudioError((current) => current?.commandId === commandId ? null : current);
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : `Could not run ${commandId}.`;
        console.error(`Studio command failed: ${commandId}`, error);
        setStudioError({ workspaceId: activeWorkspace, commandId, message });
        showToast(message, "error");
      });
  }, [activeWorkspace, commandContext, commandRegistry, showToast]);

  const renameCanonicalProject = useCallback((name: string): string | null => {
    const result = canonical.renameProject(name);
    if (!result.result.ok) {
      return result.result.diagnostics[0]?.message ?? "Project could not be renamed.";
    }
    showToast(`Project renamed to ${name}.`, "success");
    return null;
  }, [canonical, showToast]);

  const commitReadySource = useCallback(async (
    snapshot: SourceSessionSnapshot,
    generation: number,
    replacing: boolean,
  ): Promise<boolean> => {
    if (snapshot.status !== "ready" || sourceImportGenerationRef.current !== generation) return false;
    const blob = getSourceBlob();
    if (!blob) return false;
    cancelSourceCommit();
    const controller = new AbortController();
    sourceCommitControllerRef.current = controller;
    setSourceCommitting(true);
    let importedSourceId: string | null = null;
    let importedSourceRevision: number | null = null;
    try {
      const file = new File([blob], snapshot.metadata.name, {
        type: snapshot.metadata.mimeType,
        lastModified: snapshot.metadata.lastModified ?? 0,
      });
      const imported = await importSliceSource({
        store: canonical.store,
        repository: canonical.assets,
        blob,
        name: snapshot.metadata.name,
        mimeType: snapshot.metadata.mimeType,
        width: snapshot.metadata.width,
        height: snapshot.metadata.height,
        signal: controller.signal,
      });
      importedSourceId = imported.asset.id;
      importedSourceRevision = imported.revision;
      setCanonicalSliceSourceId(importedSourceId);
      await handleUpload(file, { signal: controller.signal });
      if (sourceImportGenerationRef.current !== generation) return false;
      setCommittedSourceMetadata(snapshot.metadata);
      setSliceGridSourceGeneration((current) => current + 1);
      setSourceActionError(null);
      setStudioError(null);
      navigate("slice");
      return true;
    } catch {
      if (importedSourceId && importedSourceRevision !== null &&
        canonical.store.getSnapshot().revision === importedSourceRevision) {
        const rollback = canonical.history.undo();
        if (!rollback.ok) {
          canonical.reportAssetCleanupDebt(canonical.store.getSnapshot().project.id, importedSourceId, true);
        }
      }
      if (!isSliceSourceSignalAborted(controller.signal) &&
        sourceImportGenerationRef.current === generation) {
        resetSourceSession();
        if (replacing) {
          const replacementError = Object.freeze({
            code: "decode" as const,
            message: "The validated replacement could not be opened in Slice.",
            retryable: false,
          });
          setSourceActionError(replacementError);
          showToast(`${replacementError.message} The current source was kept.`, "error");
        } else {
          setStudioError({
            workspaceId: "slice",
            commandId: "asset.import",
            message: "The validated source could not be opened in Slice.",
          });
        }
      }
      return false;
    } finally {
      if (sourceCommitControllerRef.current === controller) {
        sourceCommitControllerRef.current = null;
      }
      if (sourceImportGenerationRef.current === generation) setSourceCommitting(false);
    }
  }, [cancelSourceCommit, canonical, getSourceBlob, handleUpload, navigate, resetSourceSession, showToast]);

  const selectSliceSource = useCallback(async (
    input: File | FileList,
  ): Promise<void> => {
    const replacing = !!slicerImage;
    cancelSourceCommit();
    const generation = ++sourceImportGenerationRef.current;
    setStudioError(null);
    setSourceActionError(null);
    const snapshot = await selectSourceSession(input);
    const committed = await commitReadySource(snapshot, generation, replacing);
    if (committed && sourceImportGenerationRef.current === generation) {
      workspaceContentRef.current?.focus({ preventScroll: true });
    }
  }, [cancelSourceCommit, commitReadySource, selectSourceSession, slicerImage]);

  const retrySliceSource = useCallback(async (): Promise<void> => {
    const replacing = !!slicerImage;
    cancelSourceCommit();
    const generation = ++sourceImportGenerationRef.current;
    setStudioError(null);
    workspaceContentRef.current?.focus({ preventScroll: true });
    const snapshot = await retrySourceSession();
    const committed = await commitReadySource(snapshot, generation, replacing);
    if (committed && sourceImportGenerationRef.current === generation) {
      workspaceContentRef.current?.focus({ preventScroll: true });
    }
  }, [cancelSourceCommit, commitReadySource, retrySourceSession, slicerImage]);

  const selectSliceInput = useCallback(async (input: File | FileList): Promise<void> => {
    const file = input instanceof File ? input : input.item(0);
    if (!file) return;
    if (isVideoImportFile(file)) {
      setStudioError(null);
      setSourceActionError(null);
      setVideoImportFile(file);
      return;
    }
    await selectSliceSource(input);
  }, [selectSliceSource]);

  const hydrateImportedVideoResult = useCallback(async (
    result: VideoImportJobResult,
  ): Promise<void> => {
    const firstFrame = result.frames[0];
    if (!firstFrame) return;
    canonicalSourceRestoreRef.current = firstFrame.id;
    try {
      const blob = await canonical.assets.getBlob(firstFrame.id);
      clearSourceWorkflow();
      const generation = ++sourceImportGenerationRef.current;
      const file = new File([blob], firstFrame.name, { type: firstFrame.mimeType });
      const snapshot = await selectSourceSession(file);
      if (snapshot.status !== "ready") throw new Error("The first extracted frame could not be decoded.");
      await handleUpload(file);
      if (sourceImportGenerationRef.current !== generation) return;
      setCommittedSourceMetadata(snapshot.metadata);
      setCanonicalSliceSourceId(firstFrame.id);
      setSliceGridSourceGeneration((current) => current + 1);
      navigate("animate");
      workspaceContentRef.current?.focus({ preventScroll: true });
    } finally {
      if (canonicalSourceRestoreRef.current === firstFrame.id) {
        canonicalSourceRestoreRef.current = null;
      }
    }
  }, [canonical.assets, clearSourceWorkflow, handleUpload, navigate, selectSourceSession]);

  const launchVideoImport = useCallback((
    request: VideoImportRequest,
    queuedJob?: QueuedJobSnapshot,
  ): boolean => {
    let job: QueuedJobSnapshot | null = null;
    try {
      const timestamp = new Date().toISOString();
      job = queuedJob ?? createQueuedJob({
        id: newIrregularEntityId("video-job"),
        requestId: newIrregularEntityId("video-request"),
        kind: "video.import",
        label: `Extract ${request.file.name}`,
        createdAt: timestamp,
        timeoutMs: VIDEO_IMPORT_TIMEOUT_MS,
      });
      const activeJob = job;
      videoImportRequestsRef.current.set(activeJob.rootJobId, request);
      const handle = jobRunner.run(activeJob, createVideoImportJobTask({
        adapter: videoAdapterRef.current!,
        store: canonical.store,
        repository: canonical.assets,
        file: request.file,
        fileName: request.file.name,
        selection: request.selection,
        reportAssetCleanupDebt: canonical.reportAssetCleanupDebt,
      }));
      setJobCenterOpen(true);
      void handle.result.then(async (outcome) => {
        if (outcome.status === "succeeded") {
          videoImportRequestsRef.current.delete(activeJob.rootJobId);
          try {
            await hydrateImportedVideoResult(outcome.value);
            setJobCenterOpen(false);
            showToast(`${outcome.value.frames.length} video frames imported.`, "success");
          } catch {
            showToast("Frames were imported, but the first frame could not be opened in Slice.", "error");
          }
          return;
        }
        if (!outcome.job.error.retryable) videoImportRequestsRef.current.delete(activeJob.rootJobId);
      }).catch(() => {
        videoImportRequestsRef.current.delete(activeJob.rootJobId);
        showToast("Video import could not start.", "error", false);
      });
      return true;
    } catch {
      if (job?.attempt === 1) videoImportRequestsRef.current.delete(job.rootJobId);
      return false;
    }
  }, [canonical.assets, canonical.reportAssetCleanupDebt, canonical.store, hydrateImportedVideoResult, jobRunner, showToast]);

  const startVideoImport = useCallback((
    file: File,
    selection: VideoImportSelection,
  ): boolean => {
    const accepted = launchVideoImport({
      file,
      selection: {
        trackIndex: selection.trackIndex,
        range: { ...selection.range },
        sampling: selection.sampling.mode === "all"
          ? { mode: "all" }
          : { mode: "fps", fps: selection.sampling.fps },
      },
    });
    if (accepted) setVideoImportFile(null);
    return accepted;
  }, [launchVideoImport]);

  const retryStudioJob = useCallback((job: TerminalJobSnapshot): boolean | Promise<boolean> => {
    if (job.kind !== "video.import") return injectedRetryJob?.(job) ?? false;
    const request = videoImportRequestsRef.current.get(job.rootJobId);
    if (!request) return false;
    const retry = createRetryJob(job, {
      id: newIrregularEntityId("video-job"),
      requestId: newIrregularEntityId("video-request"),
      createdAt: new Date().toISOString(),
    });
    return retry.outcome === "created" && retry.retry !== null
      ? launchVideoImport(request, retry.retry)
      : false;
  }, [injectedRetryJob, launchVideoImport]);

  const loadProjectFile = useCallback(async (file: File): Promise<void> => {
    const portable=file.name.toLowerCase().endsWith(".spriteboy");
    try {
      if(portable){
        const {readPackage}=await import("../../core/engine/files");
        await canonical.createProject(file.name,assets=>readPackage(file,assets));
        handleNewProject();
        showToast("Full project opened.","success");
      }else{
        const loaded=await handleLoadProject(file,async (parsed)=>{
          const {readSheet}=await import("../../core/engine/files");
          const library=new Map<string,Blob>();
          if(parsed.project.builderAssets.some(item=>item.src.startsWith("blob:"))){
            const stored=await getAllAssets();
            for(const item of stored){
              if(parsed.project.builderAssets.some(a=>a.id===item.id&&a.width===item.width&&a.height===item.height&&a.name===item.name))library.set(item.id,await libraryImage(item));
            }
          }
          await canonical.createProject(file.name,assets=>readSheet(parsed,assets,library));
        });
        if(!loaded)return;
      }
      setPrecision(false);
      clearSourceWorkflow();
      setCommittedSourceMetadata(null);
      setSliceGridSourceGeneration((current) => current + 1);
      setResetSourceDialogOpen(false);
      setStudioError(null);
      workspaceContentRef.current?.focus({ preventScroll: true });
    }catch{showToast("Could not open this project. Check the file and try again.","error")}
  }, [canonical,clearSourceWorkflow,handleLoadProject,handleNewProject,showToast]);

  const confirmResetSliceSource = useCallback((): void => {
    if (!clearCanonicalSliceSourceSelection()) return;
    focusDropzoneAfterResetRef.current = true;
    setResetSourceDialogOpen(false);
    clearSourceWorkflow();
    handleResetSliceSource();
    setStudioError(null);
    navigate("slice");
  }, [clearCanonicalSliceSourceSelection, clearSourceWorkflow, handleResetSliceSource, navigate]);

  useEffect(() => {
    if (
      !focusDropzoneAfterResetRef.current || slicerImage ||
      sourceSessionSnapshot.status !== "idle" ||
      activeWorkspace !== "slice" || workspaceState.kind !== "empty"
    ) return;
    const target = dropzoneBrowseButtonRef.current;
    if (!target) return;
    focusDropzoneAfterResetRef.current = false;
    target.focus({ preventScroll: true });
  }, [activeWorkspace, slicerImage, sourceSessionSnapshot.status, workspaceState.kind]);

  const visibleSourceError = sourceActionError ?? (
    sourceSessionSnapshot.status === "error" ? sourceSessionSnapshot.error : null
  );
  const irregularTools = activeWorkspace === "slice" ? (
    <IrregularSliceTools
      project={canonicalProject}
      sourceAssetId={canonicalSliceSourceId}
      selection={wandSelection}
      toolMode={irregularToolMode}
      wandMode={wandMode}
      wandAlphaThreshold={wandAlphaThreshold}
      wandConnectivity={wandConnectivity}
      manualDraft={manualRegionDraft}
      selectedRegionId={irregularRegionId}
      spriteCount={spriteCount}
      spriteOptions={spriteOptions}
      spriteStrays={spriteStrays}
      busy={irregularBusy}
      error={irregularError}
      onToolModeChange={setIrregularToolMode}
      onWandModeChange={setWandMode}
      onWandAlphaThresholdChange={setWandAlphaThreshold}
      onWandConnectivityChange={setWandConnectivity}
      onCancelSelection={clearWandSelection}
      onManualDraftChange={(patch) => setManualRegionDraft((current) => ({ ...current, ...patch }))}
      onCreateManual={() => createManualRegion()}
      onApplyManual={applyManualRegion}
      onDeleteRegion={deleteManualRegion}
      onDuplicateRegion={duplicateManualRegion}
      onToggleHidden={toggleManualRegionHidden}
      onConvertToAsset={() => void convertManualRegionToAsset()}
      onSelectRegion={selectManualRegion}
      onSpriteCountChange={setSpriteCount}
      onSpriteOptionsChange={(patch) => setSpriteOptions((current) => ({ ...current, ...patch }))}
      onDetectSprites={() => void detectSpriteRegions()}
    />
  ) : null;
  const loadingFallback = (label: string) => <div className="p-3 text-xs text-muted-foreground">{phrase("Loading")} {ui(label)}…</div>;
  const laneTools = (
    <React.Suspense fallback={loadingFallback("tools")}>
      <LeftSidebar key={`tools-${activeWorkspace}`} isSliceWorkspace={activeWorkspace === "slice"} irregularTools={irregularTools} />
    </React.Suspense>
  );
  const laneInspector = (
    <React.Suspense fallback={loadingFallback("inspector")}>
      {showComposeProperties && canonicalCompositionId ? (
        <CompositionCanvasSettingsInspector store={canonical.store} compositionId={canonicalCompositionId} />
      ) : (
        <SlicePropertiesPanel
          controller={sliceGridController}
          store={canonical.store}
          assets={canonical.assets}
          eyedropperActive={isEyedropperActive}
          onEyedropperActiveChange={setIsEyedropperActive}
          onCleanupDebtChange={canonical.reportAssetCleanupDebt}
        />
      )}
    </React.Suspense>
  );
  const cancelActiveCanonicalTool = useCallback((): boolean => {
    if (activeWorkspace === "slice" && wandSelection.components.length > 0) {
      clearWandSelection();
      return true;
    }
    return false;
  }, [activeWorkspace, clearWandSelection, wandSelection.components.length]);
  useKeyboardShortcuts({
    registry: commandRegistry,
    executeStudioCommand: executeCommand,
    legacyCanvasKeyboardEnabled: precision && !canonicalCanvasOwnership,
    deleteSelection: handleDeleteSelection,
    nudge: (dx: number, dy: number) => {
      if (selectedIndex !== null)
        handleUpdateFrame(frames[selectedIndex].id, {
          x: frames[selectedIndex].x + dx,
          y: frames[selectedIndex].y + dy,
        });
    },
    togglePlay: () => setIsPlaying(!isPlaying),
    stepFrame: handleStepFrame,
    cancelActiveTool: cancelActiveCanonicalTool,
    closeModals: () => {
      setJobCenterOpen(false);
      setResetSourceDialogOpen(false);
      setVideoImportFile(null);
      controller.closeAllModals();
    },
    isModalOpen:
      isSettingsOpen ||
      isHelpOpen ||
      exportModal.isOpen ||
      isCommandPaletteOpen ||
      isResetSourceDialogOpen ||
      isJobCenterOpen ||
      videoImportFile !== null,
    activeAnimationId,
  });

  return (
    <div
      className="sb"
      data-studio-workspace={activeWorkspace}
    >
      <input
        ref={assetInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime,.m4v,.mkv,.mov"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!file) {
            restoreSourcePickerFocus();
            return;
          }
          videoImportRestoreFocusRef.current = sourcePickerReturnFocusRef.current;
          sourcePickerReturnFocusRef.current = null;
          void selectSliceInput(file);
        }}
      />
      <input
        ref={projectInputRef}
        type="file"
        accept="application/json,.json,.spriteboy"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void loadProjectFile(file);
        }}
      />

      <StudioHeader
        workspace={activeWorkspace}
        registry={commandRegistry}
        commandContext={commandContext}
        onExecute={executeCommand}
        onOpenJobCenter={() => setJobCenterOpen(true)}
        isJobCenterOpen={isJobCenterOpen}
        jobSummary={{ active: jobSummary.active, total: jobSummary.total }}
        projectName={canonicalProject.name}
        projectPersistenceState={canonical.persistenceState}
        projectPersistenceMessage={canonical.persistenceMessage}
        onRenameProject={renameCanonicalProject}
      />

      {activeWorkspace !== "compose" && !precision ? (
        <StudioWorkspaceErrorBoundary resetKey={canonicalProject.id+activeWorkspace}>
          {activeWorkspace==="slice"?<Desk mode={activeWorkspace} grid={sliceGridController} results={sliceResultsController}
            busy={sourceSessionBusy || canonical.persistenceState==="loading"}
            error={visibleSourceError?.message ?? studioError?.message ?? canonical.persistenceMessage ?? undefined}
            browse={()=>openSourcePicker(document.activeElement instanceof HTMLButtonElement ? document.activeElement : null)}
            open={selectSliceInput} navigate={navigate}
            more={()=>setPrecision(true)} reset={()=>setResetSourceDialogOpen(true)} />:
          <React.Suspense fallback={loadingFallback("Loading frames…")}>
            <Manual key={canonicalProject.id} mode={activeWorkspace} busy={canonical.persistenceState==="loading"} navigate={navigate} compose={openGridRegionInCompose} more={()=>setPrecision(true)}/>
          </React.Suspense>}
        </StudioWorkspaceErrorBoundary>
      ) : (
        <>
          {precision && (
            <div className="sb-tools">
              <Button variant="secondary" className="sb-btn" onClick={() => setPrecision(false)}>{phrase("Back to frames")}</Button>
              {exportSlices && canonicalSequenceAvailable && (
                <div className="sb-line">
                  <Button variant="secondary" className="sb-btn" onClick={() => setExportModal({ isOpen: true, type: "zip" })}>
                    <Layers aria-hidden="true" /> {phrase("PNG sequence (.zip)")}
                  </Button>
                  <Button variant="secondary" className="sb-btn" onClick={() => setExportModal({ isOpen: true, type: "gif" })}>
                    <Film aria-hidden="true" /> {phrase("Animation (.gif)")}
                  </Button>
                </div>
              )}
            </div>
          )}
          {showComposeProperties && <Button variant="ghost" className="sb-btn sb-inspector-toggle" aria-pressed={inspector} onClick={()=>setInspector(!inspector)}>{phrase("Inspector")}</Button>}
          <div className="sb-precision">
            {showToolsPanel && <aside data-tools>{laneTools}</aside>}
            <StudioWorkspaceErrorBoundary resetKey={`${canonicalProject.id}:${activeWorkspace}`}>
              <main
                ref={workspaceContentRef}
                tabIndex={-1}
                data-studio-workspace-content={activeWorkspace}
                aria-label={ui(`${activeWorkspaceDefinition.label} workspace content`)}
                className="flex-1 relative overflow-hidden bg-background rounded-surface border border-border/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
              >
                {!canonicalSequenceAvailable ? (
                  <section
                    aria-hidden={activeWorkspace !== "animate"}
                    className={`absolute inset-0 flex min-h-0 items-center justify-center bg-background p-6 ${activeWorkspace === "animate" ? "visible" : "invisible pointer-events-none"}`}
                    aria-label={phrase("Frame alignment")}
                  >
                    <div className="max-w-md rounded-xl border border-foreground/10 bg-surface-panel p-6 text-center">
                      <h1 className="text-base font-semibold text-foreground">{phrase("No frames to align")}</h1>
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                        {phrase("Slice a sheet or import a video to start an animation.")}
                      </p>
                    </div>
                  </section>
                ) : null}
                {activeWorkspace === "animate" && !canonicalSequenceAvailable ? null : activeWorkspace === "compose" ? (
                  <React.Suspense fallback={<div className="flex h-full items-center justify-center text-xs text-muted-foreground">{phrase("Loading Compose…")}</div>}>
                    <ComposeBootstrapWorkspace
                      key={canonicalProject.id}
                      store={canonical.store}
                      assets={canonical.assets}
                      importRequestToken={composeImportRequestToken}
                      disabled={canonical.persistenceState === "loading"}
                      onBusyChange={setComposeImportBusy}
                      onCleanupDebtChange={canonical.reportAssetCleanupDebt}
                      onCompositionReady={() => navigate("compose")}
                    />
                  </React.Suspense>
                ) : activeWorkspace === "animate" ? (
                  <React.Suspense fallback={<div className="flex h-full items-center justify-center text-xs text-muted-foreground">{phrase("Loading Animate…")}</div>}>
                    <AnimateFrameWorkspace
                      store={canonical.store}
                      assets={canonical.assets}
                      disabled={canonical.persistenceState === "loading"}
                    />
                  </React.Suspense>
                ) : activeWorkspace === "collision" ? (
                  <React.Suspense fallback={<div className="flex h-full items-center justify-center text-xs text-muted-foreground">{phrase("Loading collision…")}</div>}>
                    <CollisionWorkspacePanel />
                  </React.Suspense>
                ) : activeWorkspace === "slice" && !slicerImage && sourceSessionSnapshot.status === "ready" ? (
                  <SliceSourcePreview
                    snapshot={sourceSessionSnapshot}
                    getBlob={getSourceBlob}
                    committing={isSourceCommitting}
                  />
                ) : activeWorkspace === "slice" && !slicerImage && workspaceState.kind === "empty" ? (
                  <SliceSourceDropzone
                    snapshot={sourceSessionSnapshot}
                    disabled={isSourceCommitting}
                    committing={isSourceCommitting}
                    browseButtonRef={dropzoneBrowseButtonRef}
                    onBrowse={() => openSourcePicker(dropzoneBrowseButtonRef.current)}
                    onSelect={(input) => selectSliceInput(input as File | FileList)}
                    onRetry={retrySliceSource}
                  />
                ) : workspaceState.kind === "ready" ? (
                  exportSlices ? (
                    <React.Suspense fallback={<div className="flex h-full items-center justify-center text-xs text-muted-foreground">{phrase("Loading Export…")}</div>}>
                      <GridExportCenter
                        project={canonicalProject}
                        revision={canonical.store.getSnapshot().revision}
                        repository={canonical.assets}
                        onOpenCompose={openGridRegionInCompose}
                        onToast={showToast}
                      />
                    </React.Suspense>
                  ) : activeWorkspace === "slice" ? (
                    <SliceSourceCanvasFrame
                      snapshot={sourceSessionSnapshot}
                      metadataOverride={committedSourceMetadata}
                      legacyImageMeta={slicerImage}
                      actions={(
                        <SliceSourceActions
                          busy={sourceSessionBusy}
                          error={visibleSourceError}
                          replaceButtonRef={replaceSourceTriggerRef}
                          retryButtonRef={retrySourceTriggerRef}
                          resetButtonRef={resetSourceTriggerRef}
                          onReplace={() => {
                            setSourceActionError(null);
                            openSourcePicker(replaceSourceTriggerRef.current);
                          }}
                          onRequestReset={() => setResetSourceDialogOpen(true)}
                          onRetry={retrySliceSource}
                        />
                      )}
                      footer={<SliceResultsTray controller={sliceResultsController} />}
                    >
                      <CanvasArea
                        ref={canvasRef}
                        canonicalCanvasOwnership={canonicalCanvasOwnership}
                        onCanonicalPickColor={sliceGridController.setChromaColor}
                        canonicalRegionTool={canonicalRegionTool}
                        sliceGridOverlay={irregularToolMode !== "wand" ? null : {
                          sourceDimensions: sliceGridController.sourceDimensions,
                          effectiveLayout: sliceGridController.effectiveLayout,
                          onResizeRowBoundary: sliceGridController.setManualRowBoundary,
                          onResizeColumnBoundary: sliceGridController.setManualColumnBoundary,
                        }}
                      />
                    </SliceSourceCanvasFrame>
                  ) : (
                    <CanvasArea
                      ref={canvasRef}
                      canonicalCanvasOwnership={canonicalCanvasOwnership}
                      onCanonicalPickColor={sliceGridController.setChromaColor}
                    />
                  )
                ) : (
                  <StudioWorkspaceStateView
                    state={workspaceState}
                    registry={commandRegistry}
                    commandContext={commandContext}
                    onExecute={executeCommand}
                    onDismissError={() => setStudioError(null)}
                  />
                )}
              </main>
            </StudioWorkspaceErrorBoundary>
            {(showPropertiesPanel || showComposeProperties) && <aside data-inspector-overlay={inspector||undefined} className={showComposeProperties&&!inspector?"sb-inspector-closed":undefined}>{laneInspector}</aside>}
          </div>
        </>
      )}

      <StudioDialog
        isOpen={videoImportFile !== null}
        onClose={() => setVideoImportFile(null)}
        ariaLabel={phrase("Extract video frames")}
        restoreFocusRef={videoImportRestoreFocusRef}
        panelClassName="max-w-xl"
      >
        {videoImportFile ? (
          <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground" role="status">{phrase("Loading video controls…")}</div>}>
            <SliceVideoImportPanel
              adapter={videoAdapterRef.current!}
              file={videoImportFile}
              disabled={canonical.persistenceState === "loading"}
              onClose={() => setVideoImportFile(null)}
              onChooseAnother={() => {
                setVideoImportFile(null);
                queueMicrotask(() => openSourcePicker(videoImportRestoreFocusRef.current));
              }}
              onStart={startVideoImport}
            />
          </React.Suspense>
        ) : null}
      </StudioDialog>

      <SliceSourceResetDialog
        isOpen={isResetSourceDialogOpen}
        sourceName={committedSourceMetadata?.name ?? slicerImage?.name}
        restoreFocusRef={resetSourceTriggerRef}
        onCancel={() => setResetSourceDialogOpen(false)}
        onConfirm={confirmResetSliceSource}
      />

      <StudioDialog
        isOpen={isJobCenterOpen}
        onClose={() => setJobCenterOpen(false)}
        ariaLabel={phrase("Job Center")}
        backdropClassName="!items-stretch !justify-end !p-0 bg-background/70"
        panelClassName="!h-dvh !max-h-dvh !max-w-[420px] !rounded-none !border-y-0 !border-r-0"
      >
        <StudioPanel
          label={phrase("Job Center")}
          variant="drawer"
          onClose={() => setJobCenterOpen(false)}
          className="h-full border-0"
        >
          <JobCenter store={jobStore} runner={jobRunner} retryJob={retryStudioJob} />
        </StudioPanel>
      </StudioDialog>

      <ToastContainer toasts={toasts} onRemove={removeToast} />
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        registry={commandRegistry}
        context={commandContext}
        onExecute={executeCommand}
      />
      {exportModal.isOpen ? (
        <React.Suspense
          fallback={(
            <StudioDialog
              isOpen
              onClose={() => setExportModal({ ...exportModal, isOpen: false })}
              ariaLabel={phrase("Preparing export tools")}
            >
              <div role="status" className="p-6 text-sm text-muted-foreground">
                {phrase("Preparing export tools…")}
              </div>
            </StudioDialog>
          )}
        >
          <ExportModal
            onGenerateCode={handleGenerateCode}
            onExportPng={async (g) => {
              const b = await canvasRef.current?.exportSnapshot(g);
              if (b) {
                const u = URL.createObjectURL(b);
                const l = document.createElement("a");
                l.href = u;
                l.download = "export.png";
                l.click();
                URL.revokeObjectURL(u);
              }
            }}
            sequences={canonicalProject.rootOrder.sequenceIds
              .map((id) => canonicalProject.sequences[id])
              .filter((sequence) => sequence.celIds.length > 0)}
            selectedSequenceId={selectedSequenceId}
            onExportZip={() => exportSequence("ZIP")}
            onExportGif={(id) => exportSequence("GIF", id)}
            onCopyCode={(c) => {
              navigator.clipboard.writeText(c);
              showToast("Copied!", "success");
            }}
          />
        </React.Suspense>
      ) : null}
      {isSettingsOpen ? (
        <React.Suspense fallback={(
          <StudioDialog isOpen onClose={() => setIsSettingsOpen(false)} ariaLabel={phrase("Preparing settings")}>
            <div role="status" className="p-6 text-sm text-muted-foreground">{phrase("Preparing settings…")}</div>
          </StudioDialog>
        )}>
          <SettingsModal
            isOpen
            onClose={() => setIsSettingsOpen(false)}
            preferences={preferences}
            onUpdatePreferences={setPreferences}
          />
        </React.Suspense>
      ) : null}
      {isHelpOpen ? (
        <React.Suspense fallback={(
          <StudioDialog isOpen onClose={() => setIsHelpOpen(false)} ariaLabel={phrase("Preparing help")}>
            <div role="status" className="p-6 text-sm text-muted-foreground">{phrase("Preparing help…")}</div>
          </StudioDialog>
        )}>
          <HelpModal isOpen onClose={() => setIsHelpOpen(false)} />
        </React.Suspense>
      ) : null}
    </div>
  );
};

export default AppLayout;
