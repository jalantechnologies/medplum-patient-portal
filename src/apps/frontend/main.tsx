import "./style.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./app.component";
import { reloadOnMissingBuildFile } from "./missing-build-file";

reloadOnMissingBuildFile();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
