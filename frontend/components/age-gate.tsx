"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";

const ageKey = "ourly_age_consent_v1";
const cookieKey = "ourly_cookie_consent_v1";
const consentEvent = "ourly-consent-change";
let ageAccepted = false;
let cookieChoice: "accepted" | "declined" | undefined;

function subscribe(notify: () => void) {
  window.addEventListener(consentEvent, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(consentEvent, notify);
    window.removeEventListener("storage", notify);
  };
}

function getConsentStage() {
  try {
    if (!ageAccepted && sessionStorage.getItem(ageKey) !== "accepted") return "age";
  } catch {
    if (!ageAccepted) return "age";
  }

  try {
    const stored = cookieChoice ?? localStorage.getItem(cookieKey);
    return stored === "accepted" || stored === "declined" ? "done" : "cookies";
  } catch {
    return cookieChoice ? "done" : "cookies";
  }
}

function acceptAge() {
  ageAccepted = true;
  try {
    sessionStorage.setItem(ageKey, "accepted");
  } catch {
    // Keep the choice in memory when browser storage is unavailable.
  }
  window.dispatchEvent(new Event(consentEvent));
}

function saveCookieChoice(choice: "accepted" | "declined") {
  cookieChoice = choice;
  try {
    localStorage.setItem(cookieKey, choice);
  } catch {
    // Keep the choice in memory when browser storage is unavailable.
  }
  window.dispatchEvent(new Event(consentEvent));
}

export function AgeGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const stage = useSyncExternalStore(subscribe, getConsentStage, () => "age");
  const policyPage = pathname === "/terms" || pathname === "/privacy";
  const blocked = stage === "age" && !policyPage;
  const showCookieNotice = stage === "cookies";
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!blocked) return;
    dialog.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [blocked, stage]);

  return (
    <>
      <div inert={blocked}>{children}</div>
      {blocked && (
        <div className="fixed inset-0 z-[200] grid place-items-center overflow-y-auto bg-black/65 p-4 backdrop-blur-[6px]">
          <div
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="consent-title"
            aria-describedby="consent-description"
            tabIndex={-1}
            className="w-full max-w-[560px] rounded-[22px] border border-white/20 bg-gradient-to-br from-[var(--theme-red)] via-[#9e284d] to-[#471b38] px-6 py-7 text-center text-white shadow-2xl outline-none sm:px-[35px] sm:py-9"
          >
            <h2 id="consent-title" className="text-2xl font-extrabold sm:text-3xl">🚫 Age Confirmation</h2>
            <p id="consent-description" className="mt-6 text-base leading-[1.65] text-white sm:text-lg">
              This website contains content intended exclusively for adults. Access is restricted to individuals who are 18 years of age or older (or the minimum legal age in their jurisdiction).
            </p>
            <p className="mt-6 border-t border-white/30 pt-6 text-base leading-[1.65] text-white sm:text-lg">By selecting “Enter,” you acknowledge that you meet the legal age requirement and choose to proceed voluntarily and responsibly.</p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2 sm:gap-4">
              <button type="button" onClick={acceptAge} className="rounded-xl bg-white px-5 py-4 text-lg font-bold text-[#7e2141] transition hover:bg-white/90">I am 18+ Enter</button>
              <a href="https://www.google.com/" className="rounded-xl border border-white/35 bg-black/20 px-5 py-4 text-center text-lg font-bold text-white transition hover:bg-black/30">Exit</a>
            </div>
          </div>
        </div>
      )}
      {showCookieNotice && (
        <aside aria-label="Cookie notice" className="fixed bottom-4 right-4 z-[190] w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-white/20 bg-gradient-to-r from-[#392158] to-[#25203e] p-3 text-white shadow-xl sm:bottom-6 sm:right-6">
          <p className="text-xs leading-5">We use cookies to ensure secure access and improve your experience.</p>
          <button type="button" onClick={() => saveCookieChoice("accepted")} className="mt-2 rounded-lg bg-[var(--theme-red)] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--theme-red-hover)]">Accept</button>
        </aside>
      )}
    </>
  );
}
