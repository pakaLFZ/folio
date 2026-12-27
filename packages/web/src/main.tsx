import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { boot } from "./boot";
import { App } from "./App";
import "./shared-window/adnotae-ui.css";
import "./shared-window/adnotae-ui.js";
import "./styles.css";
import "katex/dist/katex.min.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App view={boot.view} />
  </StrictMode>,
);
