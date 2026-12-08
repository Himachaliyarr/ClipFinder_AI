import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./pages/App.jsx";
import "./style.css";
import "./page-ui.css";
import "./spatial-ui.css";
import "./light-theme.css";
import "./responsive.css";
import "./workflow-hero.css";

if (
  window.matchMedia("(pointer:fine)").matches &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches
) {
  let frame = 0;
  let x = 50;
  let y = 50;
  let activeMetricCard = null;
  let metricTiltX = 0;
  let metricTiltY = 0;
  let metricPointX = 50;
  let metricPointY = 50;
  const metricCardsToReset = new Set();

  window.addEventListener("pointermove", (event) => {
    x = (event.clientX / window.innerWidth) * 100;
    y = (event.clientY / window.innerHeight) * 100;

    const metricCard =
      event.target instanceof Element
        ? event.target.closest(".metricgrid article")
        : null;
    if (activeMetricCard && activeMetricCard !== metricCard) {
      metricCardsToReset.add(activeMetricCard);
    }
    activeMetricCard = metricCard;
    if (metricCard) {
      const bounds = metricCard.getBoundingClientRect();
      if (bounds.width > 0 && bounds.height > 0) {
        const normalizedX = Math.max(
          -0.5,
          Math.min(0.5, (event.clientX - bounds.left) / bounds.width - 0.5),
        );
        const normalizedY = Math.max(
          -0.5,
          Math.min(0.5, (event.clientY - bounds.top) / bounds.height - 0.5),
        );
        metricTiltX = -normalizedY * 8;
        metricTiltY = normalizedX * 8;
        metricPointX = (normalizedX + 0.5) * 100;
        metricPointY = (normalizedY + 0.5) * 100;
      }
    }

    if (frame) return;
    frame = window.requestAnimationFrame(() => {
      document.documentElement.style.setProperty("--pointer-x", `${x.toFixed(2)}%`);
      document.documentElement.style.setProperty("--pointer-y", `${y.toFixed(2)}%`);
      document.documentElement.style.setProperty("--pointer-dx", ((x - 50) / 50).toFixed(3));
      document.documentElement.style.setProperty("--pointer-dy", ((y - 50) / 50).toFixed(3));
      document.documentElement.style.setProperty("--pointer-dxpx", `${(((x - 50) / 50) * -3).toFixed(2)}px`);
      document.documentElement.style.setProperty("--pointer-dypx", `${(((y - 50) / 50) * -3).toFixed(2)}px`);
      metricCardsToReset.forEach((card) => {
        if (card !== activeMetricCard) {
          card.style.setProperty("--metric-tilt-x", "0deg");
          card.style.setProperty("--metric-tilt-y", "0deg");
          card.style.setProperty("--metric-point-x", "50%");
          card.style.setProperty("--metric-point-y", "50%");
        }
      });
      metricCardsToReset.clear();
      if (activeMetricCard) {
        activeMetricCard.style.setProperty("--metric-tilt-x", `${metricTiltX.toFixed(2)}deg`);
        activeMetricCard.style.setProperty("--metric-tilt-y", `${metricTiltY.toFixed(2)}deg`);
        activeMetricCard.style.setProperty("--metric-point-x", `${metricPointX.toFixed(1)}%`);
        activeMetricCard.style.setProperty("--metric-point-y", `${metricPointY.toFixed(1)}%`);
      }
      frame = 0;
    });
  }, { passive: true });
}

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
