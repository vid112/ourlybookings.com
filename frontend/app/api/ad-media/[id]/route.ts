import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[a-zA-Z0-9-]{1,100}$/.test(id)) return new NextResponse(null, { status: 400 });
  const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";
  const target = new URL(`${api.replace(/\/$/, "")}/public/media/${id}`);
  for (const name of ["previewOwner", "previewExpires", "previewSignature", "thumbnail"])
    if (request.nextUrl.searchParams.has(name)) target.searchParams.set(name, request.nextUrl.searchParams.get(name)!);
  const response = await fetch(target, { cache: "no-store", headers: { cookie: request.headers.get("cookie") || "" } }).catch(() => null);
  if (!response) return new NextResponse(null, { status: 502 });
  if (!response.ok) return new NextResponse(null, { status: response.status });
  return new NextResponse(response.body, {
    status: 200,
    headers: { "Content-Type": response.headers.get("Content-Type") || "image/webp", "Cache-Control": "private, no-store" },
  });
}
