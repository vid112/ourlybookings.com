"use client";

import { useState } from "react";
const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";

export function AdminLogout() {
  const [status, setStatus] = useState("");
  return (
    <div className="mt-4 grid gap-2">
      <button type="button" className="rounded-lg border border-white/10 p-2 text-sm"
        disabled={status === "Signing out"} onClick={async () => {
          setStatus("Signing out");
          try {
            const result = await fetch(`${apiUrl}/auth/admin/logout`, { method: "POST", credentials: "include" });
            if (!result.ok) throw new Error();
            window.location.assign("/login");
          } catch {
            setStatus("Sign-out failed. Try again.");
          }
        }}>Sign out</button>
      <span role="status" className="text-sm text-muted">{status}</span>
    </div>
  );
}
