import { useText } from '@/locale/Language';
import { phrase, ui } from '@/locale/translate';
import { Input } from "@/the-kit/components/ui/input";
import { Kbd } from "@/the-kit/components/ui/kbd";
import { Button } from "@/the-kit/components/ui/button";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Command, Search } from "lucide-react";
import type {
  StudioCommand,
  StudioCommandContext,
  StudioCommandId,
  StudioCommandRegistry,
} from "../../core/studio";
import { StudioDialog } from "../studio/StudioDialog";
import { studioShortcutTokens } from "../studio/shortcutPresentation";

interface CommandPaletteProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly registry: StudioCommandRegistry;
  readonly context: StudioCommandContext;
  readonly onExecute: (commandId: StudioCommandId) => void;
}

function searchableText(command: StudioCommand): string {
  return [command.label, command.description, command.category, ui(command.label), ui(command.description), ui(command.category), ...command.keywords]
    .join(" ")
    .toLocaleLowerCase();
}

const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  registry,
  context,
  onExecute,
}) => {
  const language=useText();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const filteredCommands = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (normalizedQuery.length === 0) return registry.commands;
    return registry.commands.filter((command) => searchableText(command).includes(normalizedQuery));
  }, [query, registry, language]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setSelectedIndex(0);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(focusTimer);
  }, [isOpen]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const item = listRef.current?.children[selectedIndex];
    if (item instanceof HTMLElement && typeof item.scrollIntoView === "function") {
      item.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  const execute = (command: StudioCommand) => {
    if (!registry.getState(command.id, context).enabled) return;
    onExecute(command.id);
    onClose();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (filteredCommands.length > 0) {
        setSelectedIndex((previous) => (previous + 1) % filteredCommands.length);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (filteredCommands.length > 0) {
        setSelectedIndex((previous) =>
          (previous - 1 + filteredCommands.length) % filteredCommands.length,
        );
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      const selected = filteredCommands[selectedIndex];
      if (selected) execute(selected);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <StudioDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={phrase("Command palette")}
      initialFocusRef={inputRef}
      backdropClassName="pt-[15vh]"
      panelClassName="max-h-[70vh] max-w-[640px] border-foreground/10"
    >
        <div className="flex h-12 items-center gap-3 border-b border-border bg-well px-4">
          <Search className="text-muted-foreground" size={18} aria-hidden="true" />
          <Input
            ref={inputRef}
            aria-label={phrase("Search commands")}
            aria-controls="studio-command-results"
            className="min-w-0 w-full"
            placeholder={phrase("Search commands…")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
          />
          <Kbd >
            Esc
          </Kbd>
        </div>

        <div id="studio-command-results" ref={listRef} className="custom-scrollbar max-h-[360px] overflow-y-auto bg-surface-panel p-2">
          {filteredCommands.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">{phrase("No matching commands.")}</div>
          ) : (
            filteredCommands.map((command, index) => {
              const state = registry.getState(command.id, context);
              const shortcut = command.shortcuts[0]
                ? studioShortcutTokens(command.shortcuts[0])
                : [];
              const selected = index === selectedIndex;
              return (
                <Button variant={selected ? "default" : "ghost"}
                  key={command.id}
                  type="button"
                  disabled={!state.enabled}
                  title={ui(state.enabled ? command.description : state.reason)}
                  onClick={() => execute(command)}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={`mb-1 flex w-full min-h-14 items-center justify-between [&_[data-slot=key-content]]:w-full [&_[data-slot=key-content]]:justify-between rounded-md px-3 py-2.5 text-left transition-colors last:mb-0 ${
                    selected ? "bg-signal text-signal-foreground" : "text-foreground hover:bg-muted"
                  } disabled:cursor-not-allowed disabled:opacity-45`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Command size={16} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{ui(command.label)}</span>
                      <span className={`block truncate text-xs ${selected ? "text-signal-foreground/80" : "text-muted-foreground"}`}>
                        {ui(state.enabled ? command.description : state.reason)}
                      </span>
                    </span>
                    <span className={`hidden rounded-full px-1.5 py-0.5 text-ui font-medium sm:inline ${selected ? "bg-foreground/15" : "bg-muted text-muted-foreground"}`}>
                      {ui(command.category)}
                    </span>
                  </span>
                  {shortcut.length > 0 && (
                    <span className="ml-3 flex shrink-0 gap-1">
                      {shortcut.map((token) => (
                        <Kbd key={token} >
                          {token}
                        </Kbd>
                      ))}
                    </span>
                  )}
                </Button>
              );
            })
          )}
        </div>

        <footer className="flex min-h-8 items-center justify-center border-t border-border bg-surface-elevated px-3 py-1.5 text-xs text-muted-foreground sm:justify-between">
          <span className="hidden sm:inline">{phrase("Commands reflect the active workspace.")}</span>
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Kbd >↑ ↓</Kbd> {phrase("Navigate")}
            <span aria-hidden="true">·</span>
            <Kbd >Enter</Kbd> {phrase("Run")}
          </span>
        </footer>
    </StudioDialog>
  );
};

export default CommandPalette;
