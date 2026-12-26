import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  createStudioCommandRegistry,
  type StudioCommandContext,
  type StudioCommandHandlers,
} from "../../core/studio/commandRegistry";
import type { StudioWorkspaceId } from "../../core/studio";
import { StudioHeader } from "../../components/studio/StudioHeader";

const commandContext: StudioCommandContext = {
  projectAvailable: true,
  projectOpenAvailable: true,
  busy: false,
  canUndo: true,
  canRedo: true,
  canvasAvailable: true,
};

function makeRegistry() {
  const handlers: StudioCommandHandlers = {
    newProject: vi.fn(),
    openProject: vi.fn(),
    saveProject: vi.fn(),
    importAsset: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    openRoute: vi.fn(),
    resetCanvas: vi.fn(),
    openCommandPalette: vi.fn(),
    openPreferences: vi.fn(),
    openHelp: vi.fn(),
  };
  return { registry: createStudioCommandRegistry(handlers), handlers };
}

function renderHeader(workspace: StudioWorkspaceId = "slice") {
  const { registry } = makeRegistry();
  const onExecute = vi.fn();
  render(
    <StudioHeader
      workspace={workspace}
      registry={registry}
      commandContext={commandContext}
      onExecute={onExecute}
    />,
  );
  return { onExecute, registry };
}

describe("StudioHeader", () => {
  it("links each tool directly and respects modified clicks", () => {
    const {onExecute} = renderHeader("animate");
    const links = within(screen.getByRole("navigation", {name:"Tools"})).getAllByRole("link");
    expect(links.map(a=>a.textContent)).toEqual(["Slice","Compose","Animate","Collisions","Export"]);
    expect(links.map(a=>a.getAttribute("href"))).toEqual(["#/studio/grid/source","#/studio/items/sheet",
      "#/studio/animation/separate","#/studio/animation/collision","#/studio/grid/deliver"]);
    expect(links.filter(a=>a.hasAttribute("aria-current"))).toEqual([links[2]]);
    fireEvent.click(links[4]);
    expect(onExecute).toHaveBeenCalledWith("lane.go.grid.deliver");
    fireEvent.click(links[0], {button:0,ctrlKey:true});
    expect(onExecute).toHaveBeenCalledTimes(1);
  });

  it("routes the real project menu and utility commands", async () => {
    const { onExecute } = renderHeader();

    fireEvent.click(screen.getByRole("button", { name: /Project/ }));
    const menu = await screen.findByRole("menu", { name: "Project actions" });
    fireEvent.click(within(menu).getByRole("menuitem", { name: "New project" }));
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Project" }));
    fireEvent.click(within(await screen.findByRole("menu", { name: "Project actions" })).getByRole("menuitem", { name: "Import image" }));

    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    fireEvent.click(screen.getByRole("button", { name: "Help and shortcuts" }));
    fireEvent.click(screen.getByRole("button", { name: "Preferences" }));

    expect(onExecute.mock.calls.map(([id]) => id)).toEqual([
      "project.new",
      "asset.import",
      "edit.undo",
      "edit.redo",
      "app.openHelp",
      "app.openPreferences",
    ]);
  });

  it("does not dispatch disabled commands and exposes the registry reason", async () => {
    const { registry } = makeRegistry();
    const onExecute = vi.fn();
    const unavailable: StudioCommandContext = {
      ...commandContext,
      projectAvailable: false,
      canUndo: false,
      canRedo: false,
    };
    render(
      <StudioHeader
        workspace="slice"
        registry={registry}
        commandContext={unavailable}
        onExecute={onExecute}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Project/ }));
    const save = within(await screen.findByRole("menu", { name: "Project actions" })).getByRole("menuitem", { name: "Save project" });
    expect(save).toHaveAttribute("aria-disabled", "true");
    expect(save).toHaveAttribute("title", "Open or create a project first.");
    fireEvent.click(save);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onExecute).not.toHaveBeenCalled();
  });

  it("renames inline with validation and preserves the Project menu keyboard flow", async () => {
    const { registry } = makeRegistry();
    const onRenameProject = vi.fn(() => null);
    render(
      <StudioHeader
        workspace="slice"
        registry={registry}
        commandContext={commandContext}
        onExecute={vi.fn()}
        projectName="Nebula"
        projectPersistenceState="saving"
        onRenameProject={onRenameProject}
      />,
    );

    const trigger = screen.getByRole("button", { name: "Project" });
    expect(trigger).toHaveTextContent("Nebula");
    fireEvent.click(trigger);
    const menu = await screen.findByRole("menu", { name: "Project actions" });
    expect(within(menu).getByRole("status")).toHaveTextContent("Saving");
    const rename = within(menu).getByRole("menuitem", { name: /Rename project/ });
    await waitFor(() => expect(rename).toHaveFocus());
    fireEvent.click(rename);

    let input = within(menu).getByRole("textbox", { name: "Project name" });
    await waitFor(() => expect(input).toHaveFocus());
    for (const key of ["Home", "End", "ArrowUp", "ArrowDown"]) {
      fireEvent.keyDown(input, { key });
      expect(input).toHaveFocus();
    }
    fireEvent.keyDown(input, { key: "Tab" });
    await waitFor(() => expect(screen.queryByRole("menu", { name: "Project actions" })).not.toBeInTheDocument());
    fireEvent.click(trigger);
    const reopenedMenu = await screen.findByRole("menu", { name: "Project actions" });
    const reopenedRename = within(reopenedMenu).getByRole("menuitem", { name: /Rename project/ });
    await waitFor(() => expect(reopenedRename).toHaveFocus());
    fireEvent.click(reopenedRename);
    input = within(reopenedMenu).getByRole("textbox", { name: "Project name" });
    await waitFor(() => expect(input).toHaveFocus());
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.submit(within(reopenedMenu).getByRole("form", { name: "Rename project" }));
    expect(within(reopenedMenu).getByRole("alert")).toHaveTextContent("required");
    expect(onRenameProject).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "  Atlas Run  " } });
    fireEvent.submit(within(reopenedMenu).getByRole("form", { name: "Rename project" }));
    expect(onRenameProject).toHaveBeenCalledWith("Atlas Run");
    expect(within(reopenedMenu).queryByRole("textbox", { name: "Project name" })).not.toBeInTheDocument();
  });

  it("exposes Job Center activity without changing command routing", async () => {
    const { registry } = makeRegistry();
    const onOpenJobCenter = vi.fn();
    render(
      <StudioHeader
        workspace="slice"
        registry={registry}
        commandContext={commandContext}
        onExecute={vi.fn()}
        onOpenJobCenter={onOpenJobCenter}
        jobSummary={{ active: 3, total: 7 }}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: "Open Job Center, 3 active jobs, 7 visible jobs",
    });
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    expect(trigger).toHaveAttribute("title", "3 active · 7 visible jobs");
    expect(trigger).toHaveTextContent("3/7");
    fireEvent.click(screen.getByRole("button", { name: /Project/ }));
    expect(await screen.findByRole("menu", { name: "Project actions" })).toBeInTheDocument();
    fireEvent.click(trigger);
    await waitFor(() => expect(screen.queryByRole("menu", { name: "Project actions" })).not.toBeInTheDocument());
    expect(onOpenJobCenter).toHaveBeenCalledTimes(1);
  });
});
