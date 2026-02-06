import { createRoot } from "react-dom/client";
import { App } from "./App";
import { StrictMode } from "react";

const el = document.querySelector("div.root");

createRoot(el, { identifierPrefix: "app" }).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
