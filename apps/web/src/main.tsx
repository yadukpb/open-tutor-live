import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./style.css";
const VoiceLab = React.lazy(() => import("./VoiceLab").then(module => ({ default: module.VoiceLab })));

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {new URLSearchParams(location.search).has("voiceLab")
      ? <React.Suspense fallback={<p>Loading voice lab…</p>}><VoiceLab /></React.Suspense>
      : <App />}
  </React.StrictMode>,
);
