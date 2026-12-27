import { phrase, ui } from '@/locale/translate';
import { Input } from "@/the-kit/components/ui/input";
import { Button } from "@/the-kit/components/ui/button";
import { useState, type FormEvent } from "react";
import { Loader2, Network } from "lucide-react";
import { useStudioControlBridge } from "./StudioControlBridgeProvider";

const DEFAULT_BRIDGE_URL = "http://127.0.0.1:43119";

export function ControlBridgeSettings() {
  const { snapshot, connect, disconnect } = useStudioControlBridge();
  const [baseUrl, setBaseUrl] = useState(DEFAULT_BRIDGE_URL);
  const [token, setToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const connected = snapshot.status === "connected";

  const handleConnect = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (submitting || token.length < 32) return;
    setSubmitting(true);
    try {
      await connect(baseUrl.trim(), token);
      setToken("");
    } catch {
      // The provider exposes a safe status message.
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisconnect = async (): Promise<void> => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await disconnect();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="pt-6 border-t border-border/20">
      <h3 className="text-xs text-muted-foreground font-bold uppercase tracking-wider mb-4 flex items-center gap-2">
        <Network size={14} aria-hidden="true" /> {phrase("Local control")}
      </h3>
      <form
        className="space-y-3 rounded-lg border border-border/50 bg-secondary/30 p-4"
        onSubmit={handleConnect}
      >
        <p className="text-xs leading-relaxed text-muted-foreground">
          {phrase("Connect this browser tab to the loopback bridge used by MCP and local agents. The token stays in memory for this tab.")}
        </p>
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-foreground">{phrase("Bridge URL")}</span>
          <Input
            type="url"
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
            disabled={connected || submitting}
            spellCheck={false}
            className="min-w-0 w-full"
          />
        </label>
        {!connected && (
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-foreground">{phrase("Session token")}</span>
            <Input
              type="password"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 w-full"
            />
          </label>
        )}
        <div
          role="status"
          aria-live="polite"
          className={`rounded border px-3 py-2 text-xs ${
            snapshot.status === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive-text"
              : connected
                ? "border-success/40 bg-success/10 text-success-text"
                : "border-border bg-surface-panel text-muted-foreground"
          }`}
        >
          {ui(snapshot.message)}
          {ui(connected && snapshot.activeOperations > 0
            ? ` ${snapshot.activeOperations} active.`
            : "")}
        </div>
        {connected ? (
          <Button variant="ghost"
            type="button"
            onClick={() => void handleDisconnect()}
            disabled={submitting}
            className="inline-flex min-h-9 items-center justify-center gap-2 px-3 text-xs disabled:opacity-50"
          >
            {submitting && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
            {phrase("Disconnect")}
          </Button>
        ) : (
          <Button variant="default"
            type="submit"
            disabled={submitting || token.length < 32 || baseUrl.trim().length === 0}
            className="inline-flex min-h-9 items-center justify-center gap-2 px-3 text-xs hover:brightness-110 disabled:opacity-50"
          >
            {submitting && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
            {phrase("Connect bridge")}
          </Button>
        )}
      </form>
    </section>
  );
}
