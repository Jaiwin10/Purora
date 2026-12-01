// Web preview only: Skia needs CanvasKit loaded before any Skia module initialises.
import { LoadSkiaWeb } from "@shopify/react-native-skia/lib/module/web";

LoadSkiaWeb({ locateFile: () => "/canvaskit.wasm" }).then(() => {
  require("expo-router/entry");
});
