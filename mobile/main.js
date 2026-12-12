import { App } from "@capacitor/app";

App.addListener("backButton", ({ canGoBack }) => {
  const modal =
    document.querySelector("dialog[open]:last-of-type") ||
    [...document.querySelectorAll("dialog[open]")].at(-1);
  if (modal) modal.close();
  else if (location.hash === "#home" || !location.hash) App.minimizeApp();
  else if (canGoBack) history.back();
  else location.hash = "home";
});
