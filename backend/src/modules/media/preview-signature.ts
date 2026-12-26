import { createHmac, timingSafeEqual } from "node:crypto";

function digest(mediaId: string, ownerId: string, expires: number, secret: string) {
  return createHmac("sha256", secret).update(`${mediaId}:${ownerId}:${expires}`).digest("hex");
}

export function signedPreviewUrl(url: string, mediaId: string, ownerId: string, secret: string) {
  const expires = Math.floor(Date.now() / 1000) + 60 * 60;
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}previewOwner=${encodeURIComponent(ownerId)}&previewExpires=${expires}&previewSignature=${digest(mediaId, ownerId, expires, secret)}`;
}

export function verifiedPreviewOwner(mediaId: string, ownerId: string | undefined, expiry: string | undefined,
  signature: string | undefined, secret: string) {
  const expires = Number(expiry);
  if (!ownerId || !Number.isSafeInteger(expires) || expires < Date.now() / 1000 || expires > Date.now() / 1000 + 60 * 60 ||
    !signature || !/^[a-f0-9]{64}$/.test(signature)) return undefined;
  const expected = Buffer.from(digest(mediaId, ownerId, expires, secret), "hex");
  const actual = Buffer.from(signature, "hex");
  return timingSafeEqual(expected, actual) ? ownerId : undefined;
}
