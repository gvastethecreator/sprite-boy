import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download, ExternalLink, FileArchive, LoaderCircle, X } from "lucide-react";
import type { AssetRepository } from "../../../core/assets";
import type { DeepReadonly } from "../../../core/stores";
import type { EntityId, StudioProject } from "../../../core/project";
import {
  createBrowserDownloadWriter,
  createGridExportPort,
  createGridExportRequest,
  GRID_EXPORT_FORMATS,
  resolveGridExportBundle,
  resolveGridRegionBlob,
} from "../../../core/engine/gridExport";

export interface GridExportCenterProps {
  readonly project: DeepReadonly<StudioProject>;
  readonly revision: number;
  readonly repository: AssetRepository;
  readonly onOpenCompose: (regionId: EntityId) => void;
  readonly onToast: (message: string, type?: "success" | "error" | "info") => void;
}

function identity(prefix: string): string {
  try {
    if (typeof globalThis.crypto?.randomUUID === "function") {
      return `${prefix}-${globalThis.crypto.randomUUID()}`;
    }
  } catch {
    // Timestamp fallback remains unique enough for one export interaction.
  }
  return `${prefix}-${Date.now().toString(36)}`;
}

export function GridExportCenter({ project, revision, repository, onOpenCompose, onToast }: GridExportCenterProps) {
  const controllerRef = useRef<AbortController | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<EntityId | null>(
    () => project.rootOrder.regionIds[0] ?? null,
  );
  const [busy, setBusy] = useState<"one" | "all" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewUrls, setPreviewUrls] = useState<Readonly<Record<EntityId, string>>>({});
  const [previewsSettled, setPreviewsSettled] = useState(false);
  useEffect(() => () => {
    controllerRef.current?.abort();
  }, []);
  useEffect(() => {
    // The export route can survive a project replacement. Abort work tied to
    // the previous graph/repository before the new props become interactive.
    controllerRef.current?.abort();
    controllerRef.current = null;
    setBusy(null);
    setError(null);
  }, [project.id, repository]);
  const regions = useMemo(
    () => project.rootOrder.regionIds.map((id) => project.regions[id]).filter((region): region is NonNullable<typeof region> => Boolean(region)),
    [project.regions, project.rootOrder.regionIds],
  );
  useEffect(() => {
    const controller = new AbortController();
    const createdUrls: string[] = [];
    let active = true;
    setPreviewUrls({});
    setPreviewsSettled(false);
    void Promise.all(regions.map(async (region) => {
      try {
        const payload = await resolveGridRegionBlob(project, repository, region.id, controller.signal);
        if (!active) return [region.id, null] as const;
        const url = URL.createObjectURL(payload.blob);
        createdUrls.push(url);
        return [region.id, url] as const;
      } catch {
        return [region.id, null] as const;
      }
    })).then((entries) => {
      if (!active) return;
      setPreviewUrls(Object.fromEntries(
        entries.filter((entry): entry is readonly [EntityId, string] => entry[1] !== null),
      ));
      setPreviewsSettled(true);
    });
    return () => {
      active = false;
      controller.abort();
      for (const url of createdUrls) URL.revokeObjectURL(url);
    };
  }, [project, repository, regions, revision]);
  useEffect(() => {
    setSelectedRegionId((current) => current && project.regions[current]
      ? current
      : project.rootOrder.regionIds[0] ?? null);
  }, [project.regions, project.rootOrder.regionIds]);
  const selected = selectedRegionId ? project.regions[selectedRegionId] : undefined;

  const cancel = () => controllerRef.current?.abort();

  const exportOne = async () => {
    if (!selected || busy) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setBusy("one");
    setError(null);
    try {
      const region = await resolveGridRegionBlob(project, repository, selected.id, controller.signal);
      const port = createGridExportPort(createBrowserDownloadWriter());
      await port.run(createGridExportRequest(
        project,
        revision,
        GRID_EXPORT_FORMATS.png,
        region.name ?? "Slice",
        { kind: "single", region },
        { requestId: identity("export"), artifactId: identity("artifact") },
        controller.signal,
      ));
      onToast(`${region.name} exported as PNG.`, "success");
    } catch (cause) {
      if (!controller.signal.aborted && controllerRef.current === controller) {
        const message = cause instanceof Error ? cause.message : "The selected region could not be exported.";
        setError(message);
        onToast(message, "error");
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setBusy(null);
      }
    }
  };

  const exportAll = async () => {
    if (regions.length === 0 || busy) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setBusy("all");
    setError(null);
    try {
      const bundle = await resolveGridExportBundle(project, repository, revision, controller.signal);
      const port = createGridExportPort(createBrowserDownloadWriter());
      await port.run(createGridExportRequest(
        project,
        revision,
        GRID_EXPORT_FORMATS.zip,
        project.name || "grid-slices",
        { kind: "bundle", bundle },
        { requestId: identity("export"), artifactId: identity("artifact") },
        controller.signal,
      ));
      onToast(`${bundle.regions.length} slices exported with manifest.`, "success");
    } catch (cause) {
      if (!controller.signal.aborted && controllerRef.current === controller) {
        const message = cause instanceof Error ? cause.message : "The Grid package could not be exported.";
        setError(message);
        onToast(message, "error");
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setBusy(null);
      }
    }
  };

  return (
    <section data-grid-export-center aria-labelledby="grid-export-title" className="flex h-full min-h-0 flex-col bg-background p-4 sm:p-5">
      <div className="mx-auto flex w-full max-w-4xl min-h-0 flex-1 flex-col gap-3">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 id="grid-export-title" className="text-lg font-semibold tracking-tight text-foreground">{phrase("Grid slices")}</h1>
          </div>
          <div className="flex items-center gap-2">
            {busy ? (
              <Button variant="ghost" type="button" onClick={cancel} aria-label={phrase("Cancel export")} className="inline-flex min-h-9 items-center gap-1.5 px-3 text-xs text-destructive-text">
                <X size={13} aria-hidden="true" /> {phrase("Cancel")}
              </Button>
            ) : null}
            <Button variant="ghost" type="button" aria-label={phrase("Export ZIP")} onClick={() => void exportAll()} disabled={regions.length === 0 || busy !== null} className="inline-flex min-h-9 items-center gap-1.5 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-40">
              {busy === "all" ? <LoaderCircle size={13} className="animate-spin" aria-hidden="true" /> : <FileArchive size={13} aria-hidden="true" />}
              {phrase("Export ZIP")}
            </Button>
          </div>
        </header>

        {regions.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-foreground/10 bg-surface-panel/40 p-8 text-center text-sm text-muted-foreground">
            {phrase("Commit Grid slices in Slice before exporting.")}
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
            <div className="min-h-0 overflow-auto rounded-xl border border-foreground/10 bg-surface-panel/50 p-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {regions.map((region, index) => {
                  const active = selectedRegionId === region.id;
                  const previewUrl = previewUrls[region.id];
                  return (
                    <Button variant="secondary"
                      type="button"
                      key={region.id}
                      aria-label={ui(`Export region ${index + 1}: ${region.name}`)}
                      aria-pressed={active}
                      onClick={() => setSelectedRegionId(region.id)}
                      className={["rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal", active ? "border-signal/60 bg-signal/10" : "border-foreground/10 bg-secondary/60 hover:border-foreground/20"].join(" ")}
                    >
                      <span className="relative flex aspect-square items-center justify-center overflow-hidden rounded-md border border-foreground/10 bg-checkered text-xs font-bold text-muted-foreground">
                        {previewUrl ? (
                          <img
                            src={previewUrl}
                            alt=""
                            className="h-full w-full object-contain [image-rendering:pixelated]"
                          />
                        ) : (
                          <span aria-hidden="true">#{String(index + 1).padStart(2, "0")}</span>
                        )}
                      </span>
                      <span className="mt-2 block truncate text-xs font-semibold text-foreground">{region.name}</span>
                      <span className="mt-1 block font-mono text-xs text-muted-foreground">{region.bounds.width}×{region.bounds.height}</span>
                    </Button>
                  );
                })}
              </div>
            </div>
            <aside className="flex min-h-0 flex-col rounded-xl border border-foreground/10 bg-surface-panel/70 p-4">
              <h2 className="truncate text-base font-semibold text-foreground">{selected?.name ?? phrase("None")}</h2>
              {selected ? (
                <p className="mt-1 font-mono text-xs text-muted-foreground">{selected.bounds.width}×{selected.bounds.height}</p>
              ) : null}
              {selected ? (
                <div className="mt-4 flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-foreground/10 bg-checkered p-2">
                  {previewUrls[selected.id] ? (
                    <img
                      src={previewUrls[selected.id]}
                      alt={ui(`${selected.name} preview`)}
                      className="h-full w-full object-contain [image-rendering:pixelated]"
                    />
                  ) : previewsSettled ? (
                    <span className="px-3 text-center text-xs text-muted-foreground">{phrase("Preview unavailable")}</span>
                  ) : (
                    <span role="status" className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                      <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />
                      {phrase("Loading preview…")}
                    </span>
                  )}
                </div>
              ) : null}
              <div className="mt-auto grid gap-2 pt-6">
                <Button variant="secondary" type="button" aria-label={phrase("Download PNG")} onClick={() => void exportOne()} disabled={!selected || busy !== null} className="inline-flex min-h-9 items-center justify-center gap-1.5 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-40">
                  {busy === "one" ? <LoaderCircle size={13} className="animate-spin" aria-hidden="true" /> : <Download size={13} aria-hidden="true" />}
                  {phrase("Download PNG")}
                </Button>
                <Button variant="ghost" type="button" aria-label={phrase("Open in Compose")} onClick={() => selected && onOpenCompose(selected.id)} disabled={!selected || busy !== null} className="inline-flex min-h-9 items-center justify-center gap-1.5 px-3 text-xs text-success-text disabled:cursor-not-allowed disabled:opacity-40">
                  <ExternalLink size={13} aria-hidden="true" /> {phrase("Open in Compose")}
                </Button>
              </div>
              {error ? <p role="alert" className="mt-3 text-xs leading-4 text-destructive-text">{ui(error)}</p> : null}
            </aside>
          </div>
        )}
      </div>
    </section>
  );
}

export default GridExportCenter;
