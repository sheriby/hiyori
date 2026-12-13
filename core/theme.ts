const names = { system: "跟随系统", light: "浅色", dark: "深色" };
type Theme = keyof typeof names;
const storageKey = "hiyori-theme";
const system = matchMedia("(prefers-color-scheme: dark)");
const root = document.documentElement;

function parse(value: string | null): Theme {
  return value === "light" || value === "dark" ? value : "system";
}

let preference: Theme = "system";
try {
  preference = parse(localStorage.getItem(storageKey));
} catch {
  // A restricted browser can still follow the OS.
}

function apply() {
  const dark = preference === "system" ? system.matches : preference === "dark";
  root.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute(
    "content", dark ? "#0b0b0d" : "#ffffff",
  );
  window.dispatchEvent(new Event("hiyori-theme"));
}
apply();
system.addEventListener("change", () => {
  if (preference === "system") apply();
});
window.addEventListener("storage", event => {
  if (event.key === storageKey || event.key === null) {
    preference = parse(event.newValue);
    apply();
  }
});

export const theme = {
  get label() { return names[preference]; },
  choices() {
    return (Object.keys(names) as Theme[]).map(value => ({
      name: names[value],
      selected: value === preference,
      choose() {
        preference = value;
        try {
          if (value === "system") localStorage.removeItem(storageKey);
          else localStorage.setItem(storageKey, value);
        } catch {
          // Keep the choice for this tab.
        }
        apply();
      },
    }));
  },
};
