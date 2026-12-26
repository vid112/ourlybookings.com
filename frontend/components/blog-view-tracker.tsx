"use client";

import { useEffect } from "react";

export function BlogViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
    const viewKey = `ourly_blog_view_${slug}`;
    const lastView = Number(sessionStorage.getItem(viewKey) ?? 0);
    if (Date.now() - lastView < 30_000) return;
    sessionStorage.setItem(viewKey, String(Date.now()));
    let sessionId = sessionStorage.getItem("ourly_blog_session_id");
    if (!sessionId) { sessionId = crypto.randomUUID(); sessionStorage.setItem("ourly_blog_session_id", sessionId); }
    void fetch(`${api}/public/analytics/events`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId, type: "PAGE_VIEW", page: `/blog/${slug}` }),
      keepalive: true,
    }).catch(() => undefined);
  }, [slug]);
  return null;
}
