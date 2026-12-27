import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Register offline service worker cleanly
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Service worker registration optional in restricted sandboxes
    });
  });
}

createRoot(document.getElementById("root")!).render(<App />);
