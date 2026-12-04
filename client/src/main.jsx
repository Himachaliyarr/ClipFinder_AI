import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./pages/App.jsx";
import "./style.css";
import "./page-ui.css";
import "./spatial-ui.css";
import "./light-theme.css";

if (window.matchMedia("(pointer:fine)").matches) {
  let frame = 0;
  let x = 50;
  let y = 50;

  window.addEventListener("pointermove", (event) => {
    x = (event.clientX / window.innerWidth) * 100;
    y = (event.clientY / window.innerHeight) * 100;

    if (frame) return;
    frame = window.requestAnimationFrame(() => {
      document.documentElement.style.setProperty("--pointer-x", `${x.toFixed(2)}%`);
      document.documentElement.style.setProperty("--pointer-y", `${y.toFixed(2)}%`);
      document.documentElement.style.setProperty("--pointer-dx", ((x - 50) / 50).toFixed(3));
      document.documentElement.style.setProperty("--pointer-dy", ((y - 50) / 50).toFixed(3));
      document.documentElement.style.setProperty("--pointer-dxpx", `${(((x - 50) / 50) * -3).toFixed(2)}px`);
      document.documentElement.style.setProperty("--pointer-dypx", `${(((y - 50) / 50) * -3).toFixed(2)}px`);
      frame = 0;
    });
  }, { passive: true });
}

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
