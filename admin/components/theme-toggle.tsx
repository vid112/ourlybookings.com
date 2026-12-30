"use client";

import { ChevronDown, SunMoon } from "lucide-react";
import { useSyncExternalStore } from "react";

const key = "ourly-theme";
const colors = "(prefers-color-scheme: dark)";
const changed = "ourly-theme-change";

function subscribe(update: () => void) {
  const media = matchMedia(colors);
  function apply() {
    const choice = preference();
    document.documentElement.dataset.theme = choice === "system" ? (media.matches ? "dark" : "light") : choice;
    update();
  }
  media.addEventListener("change", apply);
  window.addEventListener("storage", apply);
  window.addEventListener(changed, apply);
  return () => {
    media.removeEventListener("change", apply);
    window.removeEventListener("storage", apply);
    window.removeEventListener(changed, apply);
  };
}

function preference() {
  const value = localStorage.getItem(key);
  return value === "dark" || value === "system" ? value : "light";
}

export function ThemeToggle() {
  const choice = useSyncExternalStore(subscribe, preference, () => "light");
  return (
    <label className="admin-theme-control">
      <SunMoon aria-hidden="true" size={17} />
      <select aria-label="Color theme" className="theme-toggle" value={choice} onChange={(event) => {
        localStorage.setItem(key, event.target.value);
        window.dispatchEvent(new Event(changed));
      }}>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
        <option value="system">System</option>
      </select>
      <ChevronDown aria-hidden="true" size={14} />
    </label>
  );
}
