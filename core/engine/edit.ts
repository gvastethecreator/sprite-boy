import type { ProjectStore } from "../stores";
import type { ProjectCommand } from "../project";
export function edit(store: ProjectStore, ...commands: ProjectCommand[]) {
  const id = crypto.randomUUID();
  const { result } = store.dispatch({
    command: { type: "command.batch", commands },
    metadata: {
      origin: "user",
      history: "record",
      commandId: id,
      transactionId: id,
      issuedAt: new Date().toISOString(),
    },
  });
  if (!result.ok) throw new Error(result.diagnostics[0]?.message ?? "Could not save this change.");
}
