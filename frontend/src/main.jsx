import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource-variable/manrope";
import "./styles.css";
import App from "./App";
import Transfer from "./Transfer";
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    {location.pathname === "/nearby" ? (
      <main>
        <Transfer />
      </main>
    ) : (
      <App />
    )}
  </BrowserRouter>,
);
