import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource-variable/inter";
import { AuthProvider } from "./context/AuthContext";
import App from "./App";
import "./index.css";

try {
  const theme = localStorage.getItem("ruta-theme");
  const fontSize = localStorage.getItem("ruta-font-size");
  document.documentElement.dataset.theme = ["light", "dark"].includes(theme) ? theme : "dark";
  if (["small", "default", "large"].includes(fontSize)) document.documentElement.dataset.fontSize = fontSize;
} catch {
  // Preferences still work for the current session when storage is unavailable.
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
