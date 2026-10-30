import { describe, expect, it } from "vitest";
import { evaluateDeferredFeatureEvidence, EXPORT_HREF } from "../../scripts/studio-deferred-features-browser.mjs";

const chunks = {
  gif: "/assets/gifshot-B.js",
  exportModal: "/assets/ExportModal-D.js",
};

function evidence() {
  return {
    initialRequestPaths: ["/assets/index.js"],
    finalRequestPaths: [
      "/assets/index.js",
      chunks.gif,
      chunks.exportModal,
    ],
    zipSucceeded: true,
    gifSucceeded: true,
    pageFits: true,
    dialogVisible: true,
    finalRoute: EXPORT_HREF,
    consoleErrorCount: 0,
    exceptionCount: 0,
    logErrorCount: 0,
    networkFailureCount: 0,
    httpErrorCount: 0,
  };
}

describe("deferred feature production browser evidence", () => {
  it("requires zero eager requests and one request per exercised feature", () => {
    expect(evaluateDeferredFeatureEvidence(evidence(), chunks)).toMatchObject({
      status: "pass",
      metrics: {
        initialFeatureRequests: { gif: 0, exportModal: 0 },
        finalFeatureRequests: { gif: 1, exportModal: 1 },
        errors: { console: 0, exception: 0, log: 0, network: 0, http: 0 },
      },
    });
  });

  it("fails closed on eager, duplicate, error and incomplete journey evidence", () => {
    const eager = evidence();
    eager.initialRequestPaths.push(chunks.gif);
    expect(evaluateDeferredFeatureEvidence(eager, chunks).status).toBe("fail");

    const duplicate = evidence();
    duplicate.finalRequestPaths.push(chunks.gif);
    expect(evaluateDeferredFeatureEvidence(duplicate, chunks).status).toBe("fail");

    const eagerModal = evidence();
    eagerModal.initialRequestPaths.push(chunks.exportModal);
    expect(evaluateDeferredFeatureEvidence(eagerModal, chunks).status).toBe("fail");

    const errored = evidence();
    errored.consoleErrorCount = 1;
    expect(evaluateDeferredFeatureEvidence(errored, chunks).status).toBe("fail");

    const incomplete = evidence();
    incomplete.gifSucceeded = false;
    expect(evaluateDeferredFeatureEvidence(incomplete, chunks).status).toBe("fail");
    expect(() => evaluateDeferredFeatureEvidence({}, chunks)).toThrow(/invalid/);
  });
});
