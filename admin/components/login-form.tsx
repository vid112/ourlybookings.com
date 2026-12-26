"use client";

import { LoaderCircle, LockKeyhole, Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export function LoginForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  return (
    <form
      className="mt-8 space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        setState("loading");
        setError("");
        const form = new FormData(event.currentTarget);
        const response = await fetch(`${apiUrl}/auth/admin/login`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
        }).catch(() => null);
        if (!response?.ok) {
          const payload = await response?.json().catch(() => null) as { message?: string | string[] } | null;
          const message = Array.isArray(payload?.message) ? payload.message.join(", ") : payload?.message;
          setError(response ? (message || `Sign-in failed (${response.status}).`) : "Cannot reach the backend. Please try again.");
          setState("error");
          return;
        }
        router.push("/dashboard");
        router.refresh();
      }}
    >
      <label className="block">
        <span className="mb-2 block text-sm font-bold">Admin ID</span>
        <input
          name="username"
          type="text"
          autoComplete="username"
          required
          className="min-h-12 w-full rounded-xl border border-white/15 bg-surface-2 px-4"
        />
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-bold">Password</span>
        <div className="relative">
        <input
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          minLength={1}
          required
          className="min-h-12 w-full rounded-xl border border-white/15 bg-surface-2 px-4"
        />
        <button type="button" aria-label={showPassword ? "Hide password" : "Show password"}
          onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3 p-1 text-muted">
          {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
        </div>
      </label>
      <button
        disabled={state === "loading"}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 font-bold text-white disabled:opacity-60"
      >
        {state === "loading" ? (
          <LoaderCircle className="animate-spin" size={18} />
        ) : (
          <LockKeyhole size={18} />
        )}{" "}
        Sign in securely
      </button>
      {state === "error" ? (
        <p role="alert" className="rounded-xl border border-brand/40 bg-brand/10 p-4 text-sm">
          {error}
        </p>
      ) : null}
    </form>
  );
}
