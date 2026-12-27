import { Language } from '@/locale/Language';
import { phrase, ui } from '@/locale/translate';
import { Menu, MenuTrigger, MenuContent, MenuItem, MenuSeparator } from "@/the-kit/components/ui/menu";
import { Button } from "@/the-kit/components/ui/button";
import { Input } from "@/the-kit/components/ui/input";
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

  readonly menuItem?: boolean;
}



function hasControlCharacters(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function CommandButton({ commandId, registry, commandContext, onExecute, icon: Icon, menuItem }: CommandButtonProps) {
  const command = registry.getCommand(commandId);
  const state = commandState(registry, commandId, commandContext);
  const props = {
    "data-command-id": commandId,
    disabled: !state.enabled,
    title: ui(state.enabled ? command.description : state.reason),
  };
  const run = () => { if (state.enabled) onExecute(commandId); };
  return menuItem ? (
    <MenuItem {...props} onSelect={run}>
      <Icon size={16} aria-hidden />{ui(command.label)}
    </MenuItem>
  ) : (
    <Button {...props} size="icon" variant="ghost" aria-label={ui(command.label)} onClick={run}>
      <Icon size={16} aria-hidden />
    </Button>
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
  const [open, setOpen] = useState(false);
  const projectMenuRef = useRef<HTMLDivElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(projectName);
  const [renameError, setRenameError] = useState<string | null>(null);

  const actions = { registry, commandContext, onExecute };
  useEffect(() => {
    if (renaming) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    } else setRenameDraft(projectName);
  }, [renaming, projectName]);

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
    cancelRename();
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
    <header className="sb-top">
      <div className="sb-line">
        <div className="sb-brand"><i className="sb-mark" aria-hidden />Sprite Boy</div>
        <Language />
        <Menu open={open} onOpenChange={(show) => {
          setOpen(show);
          if (!show) { setRenaming(false); setRenameError(null); }
        }}>
          <MenuTrigger render={
            <Button variant="secondary" data-project-menu="" aria-label={phrase("Project")} title={phrase("Current project: ") + (projectName==="Untitled project"?phrase("Untitled project"):projectName)}>
              <span className="max-w-32 truncate">{projectName==="Untitled project"?phrase("Untitled project"):projectName}</span><ChevronDown aria-hidden />
            </Button>
          } />
          <MenuContent ref={projectMenuRef} align="start" aria-label={phrase("Project actions")} className="w-72">
            {renaming ? (
              <form className="grid gap-2 p-2" aria-label={phrase("Rename project")}
                onSubmit={(e) => { e.preventDefault(); submitRename(); }}
                onKeyDown={(e) => {
                  if (e.key === "Tab") { setOpen(false); return; }
                  e.stopPropagation();
                  if (e.key === "Escape") { e.preventDefault(); cancelRename(); }
                }}>
                <label htmlFor="studio-project-name">{phrase("Project name")}</label>
                <div className="flex min-w-0 gap-2">
                  <Input id="studio-project-name" ref={renameInputRef} maxLength={120} value={renameDraft}
                    aria-invalid={!!renameError} aria-describedby={renameError ? "studio-project-name-error" : undefined}
                    onChange={(e) => { setRenameDraft(e.target.value); setRenameError(null); }} />
                  <Button type="submit">{phrase("Save")}</Button>
                </div>
                {renameError && <p role="alert" id="studio-project-name-error" className="text-destructive-text">{ui(renameError)}</p>}
              </form>
            ) : (
              <MenuItem data-project-rename-trigger disabled={!onRenameProject} closeOnSelect={false}
                onSelect={() => setRenaming(true)}>
                <Pencil aria-hidden /><span className="truncate">{projectName==="Untitled project"?phrase("Untitled project"):projectName}</span>
                <span className="sr-only">{phrase("Rename project")}</span>
              </MenuItem>
            )}
            <div className="px-3 pb-2 text-ui text-muted-foreground" role={projectPersistenceState === "error" ? "alert" : "status"}>
              {ui(projectPersistenceMessage ?? ({loading:"Loading project…", saving:"Saving…", saved:"Saved locally", error:"Not saved"})[projectPersistenceState])}
            </div>
            <MenuSeparator />
            <CommandButton {...actions} commandId="project.new" icon={FilePlus2} menuItem />
            <CommandButton {...actions} commandId="project.open" icon={FolderOpen} menuItem />
            <CommandButton {...actions} commandId="project.save" icon={Save} menuItem />
            <MenuSeparator />
            <CommandButton {...actions} commandId="asset.import" icon={Upload} menuItem />
          </MenuContent>
        </Menu>
        <div className="flex" data-edit-actions="" aria-label={phrase("Edit actions")}>
          <CommandButton {...actions} commandId="edit.undo" icon={Undo2} />
          <CommandButton {...actions} commandId="edit.redo" icon={Redo2} />
        </div>
      </div>
      <nav aria-label={phrase("Tools")} className="sb-nav">
        {spaces.map(([id,label,Icon])=>{
          const route = getRouteForMount(id);
          const command = routeCommandId(route);
          return <a key={id} data-tab-id={id} href={routeHref(route)} aria-current={workspace===id ? "page" : undefined}
            onClick={event=>executeLane(event,command)}><Icon size={16} aria-hidden />{ui(label)}</a>;
        })}
      </nav>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {onOpenJobCenter ? (
          <Button variant="ghost"
            type="button"
            aria-haspopup="dialog"
            aria-expanded={isJobCenterOpen}
            aria-label={ui(`Open Job Center, ${jobSummary.active} active ${jobSummary.active === 1 ? "job" : "jobs"}, ${jobSummary.total} visible ${jobSummary.total === 1 ? "job" : "jobs"}`)}
            title={ui(`${jobSummary.active} active · ${jobSummary.total} visible jobs`)}
            onClick={() => {
              setOpen(false);
              onOpenJobCenter();
            }}
            className="px-2"
          >
            <Activity size={15} strokeWidth={1.8} aria-hidden="true" />
            <span className="hidden text-ui font-semibold md:inline">{phrase("Jobs")}</span>
            {jobSummary.total > 0 ? (
              <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-xs font-bold leading-4 text-primary-foreground">
                {ui(jobSummary.active > 99 ? "99+" : jobSummary.active)}/
                {ui(jobSummary.total > 99 ? "99+" : jobSummary.total)}
              </span>
            ) : null}
          </Button>
        ) : null}
        <div className="flex items-center gap-1 border-l border-border pl-2">
          <CommandButton
            commandId="app.openHelp"
            registry={registry}
            commandContext={commandContext}
            onExecute={onExecute}
            icon={CircleHelp}
          />
          <CommandButton
            commandId="app.openPreferences"
            registry={registry}
            commandContext={commandContext}
            onExecute={onExecute}
            icon={Settings}
          />
        </div>
      </div>
    </header>
  );
};

export default StudioHeader;
