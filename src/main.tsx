import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/App";
import { RouterProvider } from "@/lib/router";
import "@/styles.css";
import { config } from "@/config/config";
import { GoogleReCaptchaProvider } from "react-google-recaptcha-v3";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element not found");
}

createRoot(rootElement).render(
  <StrictMode>
    <GoogleReCaptchaProvider
  reCaptchaKey={config.recaptchaSiteKey}
  scriptProps={{
    async: true,
    defer: true,
    appendTo: "head",
  }}
>

    <RouterProvider>
      <App />
    </RouterProvider>
    </GoogleReCaptchaProvider>
  </StrictMode>,
);
