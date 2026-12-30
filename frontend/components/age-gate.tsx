"use client";

import { Ban, Cookie } from "lucide-react";
import styles from "./age-gate.module.css";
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
        <div className={styles.overlay}>
          <div
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="consent-title"
            aria-describedby="consent-description"
            tabIndex={-1}
            className={styles.dialog}
          >
            <div>
              <Ban className={styles.icon} strokeWidth={2.7} aria-hidden="true" />
              <h2 id="consent-title" className={styles.title}>Age <span>Confirmation</span></h2>
              <p id="consent-description" className={styles.copy}>
                This website contains content intended exclusively for adults. Access is restricted to individuals who are 18 years of age or older (or the minimum legal age in their jurisdiction).
              </p>
              <div className={styles.divider} aria-hidden="true" />
              <p className={styles.copy}>By selecting &ldquo;Enter,&rdquo; you acknowledge that you meet the legal age requirement and choose to proceed voluntarily and responsibly.</p>
              <div className={styles.actions}>
                <button type="button" onClick={acceptAge} className={styles.enter}>I am 18+ Enter</button>
                <a href="https://www.google.com/" className={styles.exit}>Exit</a>
              </div>
            </div>
          </div>
        </div>
      )}
      {showCookieNotice && (
        <aside aria-label="Cookie notice" className={styles.cookieNotice}>
          <span className={styles.cookieIcon} aria-hidden="true"><Cookie strokeWidth={1.8} /></span>
          <p className={styles.cookieCopy}>We use cookies to ensure secure access and improve your experience.</p>
          <button type="button" onClick={() => saveCookieChoice("accepted")} className={styles.cookieAccept}>Accept</button>
        </aside>
      )}
    </>
  );
}
