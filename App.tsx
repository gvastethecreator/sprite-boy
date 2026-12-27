import { useText } from '@/locale/Language';
import { phrase } from '@/locale/translate';
import React from "react";
import { ProjectProvider } from "./contexts/ProjectContext";
import { StudioLocalStoresProvider } from "./contexts/StudioStoreContext";
import { CanonicalProjectProvider } from "./contexts/CanonicalProjectContext";
import { StudioControlBridgeProvider } from "./features/control/StudioControlBridgeProvider";

// Load the editor in parallel with opening the local project database.
const AppLayout = React.lazy(() => import("./components/layout/AppLayout"));

function App() {
  useText();
  return (
    <StudioLocalStoresProvider>
      <CanonicalProjectProvider>
        <StudioControlBridgeProvider>
          <ProjectProvider>
            <React.Suspense fallback={
              <main className="grid h-dvh place-content-center gap-3 text-center" role="status">
                <h1 className="font-heading text-3xl">Sprite Boy</h1>
                <p className="text-muted-foreground">{phrase("Opening your workspace…")}</p>
              </main>
            }>
              <AppLayout />
            </React.Suspense>
          </ProjectProvider>
        </StudioControlBridgeProvider>
      </CanonicalProjectProvider>
    </StudioLocalStoresProvider>
  );
}

export default App;
