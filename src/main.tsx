import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

import { isNativeApp } from "./utils/apiConfig";

// Register offline service worker cleanly on web (not inside native Android APK)
if ("serviceWorker" in navigator && !isNativeApp()) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Service worker registration optional in restricted sandboxes
    });
  });
}

createRoot(document.getElementById("root")!).render(<App />);
