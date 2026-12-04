import { useCallback, useEffect, useState } from "react";
import { Toaster } from "@/ui/components/toaster";
import { TooltipProvider } from "@/ui/components/tooltip";
import { useToast } from "@/hooks/use-toast";
import HomeScreen from "@/ui/screens/HomeScreen";
import PickerScreen from "@/ui/screens/PickerScreen";
import BuildingScreen from "@/ui/screens/BuildingScreen";
import EditorScreen from "@/ui/screens/EditorScreen";
import SplashScreen from "@/ui/screens/SplashScreen";
import { useAppStore } from "@/store/appStore";

/** Screens are state-driven (Stage 12 tree has no router). */
const App = () => {
  const screen = useAppStore((s) => s.screen);
  const importResult = useAppStore((s) => s.importResult);
  const clearImportResult = useAppStore((s) => s.clearImportResult);
  const init = useAppStore((s) => s.init);
  const { toast } = useToast();
  const [splashing, setSplashing] = useState(true);
  const splashDone = useCallback(() => setSplashing(false), []);

  // M11 Flow H step 1: boot reopens the last active draft (once; the
  // store guards against StrictMode's double effect).
  useEffect(() => {
    void init();
  }, [init]);

  // Import feedback follows the user wherever the batch lands them — since
  // M2 that is the editor, so the toast lives here rather than on Home.
  useEffect(() => {
    if (!importResult) return;
    const skipped = importResult.failures.length;
    const unanalyzed = importResult.analysisFailures.length;
    const description = [
      skipped > 0
        ? `${skipped} skipped: ${importResult.failures.map((failure) => failure.name).join(", ")}`
        : null,
      unanalyzed > 0
        ? `Could not analyse: ${importResult.analysisFailures
            .map((failure) => failure.name)
            .join(", ")}`
        : null,
    ]
      .filter((part): part is string => part !== null)
      .join(". ");
    toast({
      title: `${importResult.imported} item${importResult.imported === 1 ? "" : "s"} imported`,
      description: description || undefined,
    });
    clearImportResult();
  }, [importResult, toast, clearImportResult]);

  return (
    <TooltipProvider>
      {screen === "picker" ? (
        <PickerScreen />
      ) : screen === "building" ? (
        <BuildingScreen />
      ) : screen === "editor" ? (
        <EditorScreen />
      ) : (
        <HomeScreen />
      )}
      <Toaster />
      {splashing && <SplashScreen onDone={splashDone} />}
    </TooltipProvider>
  );
};

export default App;
