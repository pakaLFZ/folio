import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { boot } from "./boot";
import { App } from "./App";
import "./styles.css";
import "katex/dist/katex.min.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App view={boot.view} />
  </StrictMode>,
);
