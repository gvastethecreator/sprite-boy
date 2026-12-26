import React, { useEffect, useRef, useState } from "react";
import { Activity, ChevronDown, CircleHelp, FilePlus2, FolderOpen, Pencil, Redo2,
  Save, Settings, Undo2, Upload, Scissors, Layers, Play, Scan, Download } from "lucide-react";
import { getRouteForMount, routeCommandId, routeHref, type StudioWorkspaceId } from "../../core/studio";
import type {
  StudioCommandContext,
  StudioCommandId,
  StudioCommandRegistry,
  StudioCommandState,
} from "../../core/studio/commandRegistry";

export interface StudioHeaderProps {
  readonly workspace: StudioWorkspaceId;
  readonly registry: StudioCommandRegistry;
  readonly commandContext: StudioCommandContext;
  readonly onExecute: (commandId: StudioCommandId) => void;
  readonly onOpenJobCenter?: () => void;
  readonly isJobCenterOpen?: boolean;
  readonly jobSummary?: { readonly active: number; readonly total: number };
  readonly projectName?: string;
  readonly projectPersistenceState?: "loading" | "saved" | "saving" | "error";
  readonly projectPersistenceMessage?: string | null;
  readonly onRenameProject?: (name: string) => string | null;
}

const spaces = [
  ["slice", "Slice", Scissors],
  ["compose", "Compose", Layers],
  ["animate", "Animate", Play],
  ["collision", "Collisions", Scan],
  ["export", "Export", Download],
] as const;

function commandState(
  registry: StudioCommandRegistry,
  commandId: StudioCommandId,
  context: StudioCommandContext,
): StudioCommandState {
  return registry.getState(commandId, context);
}

interface CommandButtonProps {
  readonly commandId: StudioCommandId;
  readonly registry: StudioCommandRegistry;
  readonly commandContext: StudioCommandContext;
  readonly onExecute: (commandId: StudioCommandId) => void;
  readonly icon: React.ComponentType<{
    size?: number;
    strokeWidth?: number;
    className?: string;
    "aria-hidden"?: boolean | "true";
  }>;
  readonly className?: string;
  readonly menuItem?: boolean;
}

type OpenHeaderMenu = "project" | null;

function getEnabledMenuItems(menu: HTMLElement): HTMLElement[] {
  return Array.from(
    menu.querySelectorAll<HTMLElement>(
      '[role="menuitem"]:not([disabled]):not([aria-disabled="true"])',
    ),
  );
}

function hasControlCharacters(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function CommandButton({
  commandId,
  registry,
  commandContext,
  onExecute,
  icon: Icon,
  className = "",
  menuItem = false,
}: CommandButtonProps) {
  const command = registry.getCommand(commandId);
  const state = commandState(registry, commandId, commandContext);
  const disabled = !state.enabled;
  const reason = state.enabled ? command.description : state.reason;

  return (
    <button
      type="button"
      role={menuItem ? "menuitem" : undefined}
      tabIndex={menuItem ? -1 : undefined}
      data-command-id={commandId}
      disabled={disabled}
      aria-disabled={disabled}
      title={reason}
      onClick={() => {
        if (!disabled) onExecute(commandId);
      }}
      className={[
        menuItem
          ? "flex w-full items-center gap-3 px-3 py-2 text-left text-xs text-textMain hover:bg-accent/10 hover:text-accent"
          : "inline-flex items-center justify-center rounded-md text-textMuted hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-35",
        "transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        className,
      ].join(" ")}
    >
      <Icon size={menuItem ? 14 : 15} strokeWidth={1.8} aria-hidden="true" />
      <span className={menuItem ? undefined : "sr-only"}>{command.label}</span>
    </button>
  );
}

export const StudioHeader: React.FC<StudioHeaderProps> = ({
  workspace,
  registry,
  commandContext,
  onExecute,
  onOpenJobCenter,
  isJobCenterOpen = false,
  jobSummary = { active: 0, total: 0 },
  projectName = "Untitled project",
  projectPersistenceState = "saved",
  projectPersistenceMessage = null,
  onRenameProject,
}) => {
  const [openMenu, setOpenMenu] = useState<OpenHeaderMenu>(null);
  const projectTriggerRef = useRef<HTMLButtonElement>(null);
  const projectMenuRef = useRef<HTMLDivElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(projectName);
  const [renameError, setRenameError] = useState<string | null>(null);

  const restoreMenuTrigger = () => {
    window.requestAnimationFrame(() => projectTriggerRef.current?.focus());
  };

  const closeMenu = (restoreFocus = false) => {
    const menu = openMenu;
    setOpenMenu(null);
    if (restoreFocus && menu) restoreMenuTrigger();
  };

  useEffect(() => {
    if (!openMenu) return;
    const menu = projectMenuRef.current;
    const frame = window.requestAnimationFrame(() => {
      const firstItem = menu ? getEnabledMenuItems(menu)[0] : undefined;
      firstItem?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [openMenu]);

  useEffect(() => {
    if (!renaming) {
      setRenameDraft(projectName);
      setRenameError(null);
      return;
    }
    window.requestAnimationFrame(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    });
  }, [projectName, renaming]);

  useEffect(() => {
    if (openMenu === "project" || !renaming) return;
    setRenaming(false);
    setRenameDraft(projectName);
    setRenameError(null);
  }, [openMenu, projectName, renaming]);

  const cancelRename = () => {
    setRenaming(false);
    setRenameDraft(projectName);
    setRenameError(null);
    window.requestAnimationFrame(() => {
      projectMenuRef.current?.querySelector<HTMLElement>('[data-project-rename-trigger]')?.focus();
    });
  };

  const submitRename = () => {
    const normalized = renameDraft.trim();
    if (!normalized) {
      setRenameError("Project name is required.");
      renameInputRef.current?.focus();
      return;
    }
    if (normalized.length > 120 || hasControlCharacters(normalized)) {
      setRenameError("Use 120 characters or fewer without control characters.");
      renameInputRef.current?.focus();
      return;
    }
    const error = onRenameProject?.(normalized) ?? null;
    if (error) {
      setRenameError(error);
      renameInputRef.current?.focus();
      return;
    }
    setRenaming(false);
    setRenameError(null);
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu(true);
      return;
    }
    if (event.key === "Tab") {
      closeMenu(false);
      return;
    }

    const items = getEnabledMenuItems(event.currentTarget);
    if (items.length === 0) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    let nextIndex: number | null = null;
    if (event.key === "ArrowDown") nextIndex = (currentIndex + 1) % items.length;
    if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + items.length) % items.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = items.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    items[nextIndex]?.focus();
  };

  const executeProjectCommand = (commandId: StudioCommandId) => {
    onExecute(commandId);
    closeMenu(true);
  };

  const executeLane = (
    event: React.MouseEvent<HTMLAnchorElement>,
    commandId: StudioCommandId,
  ) => {
    const state = commandState(registry, commandId, commandContext);
    if (!state.enabled) {
      event.preventDefault();
      return;
    }
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    onExecute(commandId);
  };

  return (
    <header className="sb-top relative z-50">
      <div className="flex min-w-0 items-center gap-2">
        <div className="sb-brand"><i className="sb-mark" aria-hidden="true" />Sprite Boy</div>

        <div className="mx-1 hidden h-6 w-px bg-white/10 sm:block" />

        <div className="relative">
          <button
            ref={projectTriggerRef}
            type="button"
            aria-label="Project"
            title={`Current project: ${projectName}`}
            aria-haspopup="menu"
            aria-expanded={openMenu === "project"}
            aria-controls="studio-project-menu"
            onClick={() => setOpenMenu((current) => current === "project" ? null : "project")}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-textMuted transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-3"
          >
            <span className="max-w-32 truncate">{projectName}</span>
            <ChevronDown size={12} aria-hidden="true" className={openMenu === "project" ? "rotate-180 opacity-70" : "opacity-60"} />
          </button>
          {openMenu === "project" && (
            <>
              <div
                aria-hidden="true"
                className="fixed inset-0 z-40 cursor-default"
                onPointerDown={() => closeMenu(true)}
              />
              <div
                ref={projectMenuRef}
                id="studio-project-menu"
                role="menu"
                aria-label="Project actions"
                onKeyDown={handleMenuKeyDown}
                className="absolute left-0 top-full z-50 mt-1 w-52 rounded-lg border border-border bg-panel py-1 shadow-xl"
              >
                <div className="border-b border-white/5 px-3 py-2.5">
                  {renaming ? (
                    <form
                      aria-label="Rename project"
                      onSubmit={(event) => {
                        event.preventDefault();
                        submitRename();
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== "Escape") return;
                        event.preventDefault();
                        event.stopPropagation();
                        cancelRename();
                      }}
                    >
                      <label htmlFor="studio-project-name" className="text-[10px] font-bold uppercase tracking-wider text-textMuted">
                        Project name
                      </label>
                      <div className="mt-1.5 flex gap-1.5">
                        <input
                          ref={renameInputRef}
                          id="studio-project-name"
                          value={renameDraft}
                          maxLength={120}
                          aria-invalid={Boolean(renameError)}
                          aria-describedby={renameError ? "studio-project-name-error" : undefined}
                          onChange={(event) => {
                            setRenameDraft(event.target.value);
                            setRenameError(null);
                          }}
                          onKeyDown={(event) => {
                            if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
                              event.stopPropagation();
                            }
                          }}
                          className="min-w-0 flex-1 rounded-md border border-white/10 bg-input px-2 py-1.5 text-xs text-textMain outline-none focus:border-accent focus:ring-1 focus:ring-accent"
                        />
                        <button
                          type="submit"
                          className="rounded-md border border-accent/40 bg-accent/15 px-2 text-[10px] font-bold text-accent hover:bg-accent/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          Save
                        </button>
                      </div>
                      {renameError ? (
                        <p id="studio-project-name-error" role="alert" className="mt-1.5 text-[10px] leading-4 text-red-300">
                          {renameError}
                        </p>
                      ) : null}
                    </form>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      tabIndex={-1}
                      data-project-rename-trigger
                      disabled={!onRenameProject}
                      onClick={() => setRenaming(true)}
                      className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-xs text-textMain hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40"
                    >
                      <Pencil size={13} aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{projectName}</span>
                      <span className="sr-only">Rename project</span>
                    </button>
                  )}
                  <p
                    role={projectPersistenceState === "error" ? "alert" : "status"}
                    aria-live="polite"
                    className={`mt-1.5 text-[9px] ${projectPersistenceState === "error" ? "text-red-300" : "text-textMuted"}`}
                  >
                    {projectPersistenceMessage ?? (
                      projectPersistenceState === "loading" ? "Loading project…"
                        : projectPersistenceState === "saving" ? "Saving…"
                          : projectPersistenceState === "error" ? "Not saved"
                            : "Saved locally"
                    )}
                  </p>
                </div>
                <CommandButton
                  commandId="project.new"
                  registry={registry}
                  commandContext={commandContext}
                  onExecute={executeProjectCommand}
                  icon={FilePlus2}
                  menuItem
                />
                <CommandButton
                  commandId="project.open"
                  registry={registry}
                  commandContext={commandContext}
                  onExecute={executeProjectCommand}
                  icon={FolderOpen}
                  menuItem
                />
                <CommandButton
                  commandId="project.save"
                  registry={registry}
                  commandContext={commandContext}
                  onExecute={executeProjectCommand}
                  icon={Save}
                  menuItem
                />
                <div className="my-1 h-px bg-white/5" />
                <CommandButton
                  commandId="asset.import"
                  registry={registry}
                  commandContext={commandContext}
                  onExecute={executeProjectCommand}
                  icon={Upload}
                  menuItem
                />
              </div>
            </>
          )}
        </div>

        <div className="hidden items-center gap-0.5 rounded-md border border-white/5 bg-surface p-0.5 sm:flex" aria-label="Edit actions">
          <CommandButton
            commandId="edit.undo"
            registry={registry}
            commandContext={commandContext}
            onExecute={onExecute}
            icon={Undo2}
            className="h-7 w-7"
          />
          <div className="h-3 w-px bg-white/10" />
          <CommandButton
            commandId="edit.redo"
            registry={registry}
            commandContext={commandContext}
            onExecute={onExecute}
            icon={Redo2}
            className="h-7 w-7"
          />
        </div>
      </div>

      <nav aria-label="Tools" className="sb-nav">
        {spaces.map(([id,label,Icon])=>{
          const route = getRouteForMount(id);
          const command = routeCommandId(route);
          return <a key={id} data-tab-id={id} href={routeHref(route)} aria-current={workspace===id ? "page" : undefined}
            onClick={event=>executeLane(event,command)}><Icon size={16} aria-hidden />{label}</a>;
        })}
      </nav>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {onOpenJobCenter ? (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={isJobCenterOpen}
            aria-label={`Open Job Center, ${jobSummary.active} active ${jobSummary.active === 1 ? "job" : "jobs"}, ${jobSummary.total} visible ${jobSummary.total === 1 ? "job" : "jobs"}`}
            title={`${jobSummary.active} active · ${jobSummary.total} visible jobs`}
            onClick={() => {
              closeMenu(false);
              onOpenJobCenter();
            }}
            className="relative inline-flex h-8 items-center gap-1.5 rounded-md border border-white/10 bg-surface px-2 text-textMuted transition-colors hover:bg-white/10 hover:text-textMain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Activity size={15} strokeWidth={1.8} aria-hidden="true" />
            <span className="hidden text-[11px] font-semibold md:inline">Jobs</span>
            {jobSummary.total > 0 ? (
              <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-[9px] font-bold leading-4 text-white">
                {jobSummary.active > 99 ? "99+" : jobSummary.active}/
                {jobSummary.total > 99 ? "99+" : jobSummary.total}
              </span>
            ) : null}
          </button>
        ) : null}
        <div className="hidden items-center gap-1 border-l border-white/10 pl-2 sm:flex">
          <CommandButton
            commandId="app.openHelp"
            registry={registry}
            commandContext={commandContext}
            onExecute={onExecute}
            icon={CircleHelp}
            className="h-8 w-8"
          />
          <CommandButton
            commandId="app.openPreferences"
            registry={registry}
            commandContext={commandContext}
            onExecute={onExecute}
            icon={Settings}
            className="h-8 w-8"
          />
        </div>
      </div>
    </header>
  );
};

export default StudioHeader;
