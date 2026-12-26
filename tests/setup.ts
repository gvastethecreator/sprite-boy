import "@testing-library/jest-dom/vitest";
import { afterAll } from "vitest";

// jsdom ships the UA rule that hides popovers, but does not present the SDK's
// open top layer like Chromium. Limit the rule to mounted, open surfaces.
if (typeof document !== "undefined") {
  // Settle the UI kit's deferred engine listener while the DOM still exists.
  afterAll(() => { window.dispatchEvent(new Event("pointerdown")); });
  const style = document.createElement("style");
  style.textContent = "[popover][data-open]:not([hidden]) { display: block }";
  document.head.append(style);
  // Layout observers and scroll behavior are exercised in Chromium.
  function isRendered(element: HTMLElement): boolean {
    const style = getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden"
      && (!element.parentElement || isRendered(element.parentElement));
  }
  HTMLElement.prototype.checkVisibility ??= function () {
    return this.isConnected && !this.closest("[hidden]") && isRendered(this);
  };
  HTMLElement.prototype.scrollIntoView ??= () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// Stub for canvas context when a test uses jsdom. Node-only contract tests skip it.
if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = function () {
    return null;
  } as any;
}

// Stub for Web Worker
class WorkerStub {
  onmessage: ((e: MessageEvent) => void) | null = null;
  postMessage() {}
  terminate() {}
}

Object.defineProperty(globalThis, "Worker", { value: WorkerStub, configurable: true });

// Stub for URL.createObjectURL
URL.createObjectURL = () => "blob:stub";
URL.revokeObjectURL = () => {};
