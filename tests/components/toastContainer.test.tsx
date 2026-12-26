import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ToastContainer from "../../components/overlays/ToastContainer";

describe("ToastContainer", () => {
  it("keeps compact notifications above bottom controls and exposes dismissal", async () => {
    const onRemove = vi.fn();
    render(
      <ToastContainer
        toasts={[{ id: "saved", msg: "Project saved", type: "success" }]}
        onRemove={onRemove}
      />,
    );

    const region = document.querySelector('[data-name="toaster"]');
    expect(region).toHaveClass("bottom-[calc(env(safe-area-inset-bottom)+4rem)]");
    expect(region).toHaveClass("sm:bottom-6");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Project saved"));
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification: Project saved" }));
    await waitFor(() => expect(onRemove).toHaveBeenCalledWith("saved"));
  });
});
