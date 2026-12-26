function safeSegment(value: string, fallback: string) {
  return value.normalize("NFKC").trim().toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || fallback;
}

export function advertiserMediaFolder(profileName: string, adTitle: string | null | undefined, userId: string, adId: string) {
  return `advertisements/${safeSegment(profileName, "profile")}--${safeSegment(adId, "ad")}/${safeSegment(adTitle || profileName, "title")}--${safeSegment(adId, "ad")}/${safeSegment(userId, "account")}`;
}

export function belongsToAdvertiserAd(folder: string, userId: string, adId: string) {
  const parts = folder.split("/");
  return (parts.length === 3 && parts[0] === "advertisements" && parts[1] === userId && parts[2] === adId)
    || (parts.length === 4 && parts[0] === "advertisements" && parts[2] === userId && parts[3] === adId)
    || (parts.length === 4 && parts[0] === "advertisements" && parts[1].endsWith(`--${adId}`) && parts[2].endsWith(`--${adId}`) && parts[3] === userId)
    || (parts.length === 5 && parts[0] === "advertisements" && parts[3] === userId && parts[4] === adId);
}

export function namedMediaKey(folder: string, originalName: string | undefined, id: string, extension: string) {
  const filename = (originalName ?? "image").split(/[\\/]/).pop() ?? "image";
  const basename = filename.replace(/\.[^.]+$/, "");
  const safeName = basename.normalize("NFKC").replace(/[\\/:*?"<>|\x00-\x1f]/g, "-").trim().slice(0, 120) || "image";
  return `${folder}/${id}/${safeName}.${extension}`;
}
