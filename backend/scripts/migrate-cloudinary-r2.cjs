const { appendFile, readFile, writeFile } = require("node:fs/promises");
const { randomUUID } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const { ConfigService } = require("@nestjs/config");
const { R2StorageService } = require("../dist/modules/media/r2-storage.service");

const [mode = "--dry-run", report] = process.argv.slice(2);
if (!["--dry-run", "--apply", "--rollback"].includes(mode) || !report || !process.env.DATABASE_URL) {
  throw new Error("Usage: node --env-file=<target.env> scripts/migrate-cloudinary-r2.cjs --dry-run|--apply|--rollback <report.jsonl>");
}

const config = new ConfigService({
  MAX_IMAGE_SIZE_MB: Number(process.env.MAX_IMAGE_SIZE_MB || 5),
  IMAGE_QUALITY: Number(process.env.IMAGE_QUALITY || 85),
});
const r2 = new R2StorageService(config);
const prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
const legacy = { startsWith: "https://res.cloudinary.com/" };
const reportRow = (record) => appendFile(report, JSON.stringify(record) + "\n", { mode: 0o600 });

async function download(url) {
  const parsed = new URL(url);
  if (parsed.origin !== "https://res.cloudinary.com" || parsed.username || parsed.password)
    throw new Error("Unexpected legacy media host");
  let error;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(parsed, { redirect: "error", signal: AbortSignal.timeout(20_000) });
      if (!response.ok || !response.body) throw new Error(`Legacy image HTTP ${response.status}`);
      const max = config.get("MAX_IMAGE_SIZE_MB") * 1024 * 1024;
      const buffers = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.byteLength;
        if (size > max) throw new Error("Legacy image exceeds configured limit");
        buffers.push(chunk);
      }
      return Buffer.concat(buffers);
    } catch (failure) {
      error = failure;
    }
  }
  throw error;
}

async function store(key, image) {
  const thumb = r2.thumbnail(key);
  await r2.put(key, image.data);
  await r2.put(thumb, image.preview);
  const [full, preview] = await Promise.all([r2.get(key), r2.get(thumb)]);
  if (!full.equals(image.data) || !preview.equals(image.preview)) throw new Error("R2 read-back mismatch");
}

async function migrate(entry) {
  if (mode === "--dry-run" || entry.skip) {
    await reportRow({ ...entry, status: entry.skip ? "review" : "candidate" });
    return;
  }
  let plan;
  try {
    const image = await r2.optimize(await download(entry.before.secureUrl));
    const assetId = entry.type === "asset" ? entry.id : randomUUID();
    const key = `${entry.folder}/${randomUUID()}.webp`;
    const url = new URL(`/api/v1/public/media/${assetId}`, process.env.MEDIA_API_URL).href;
    plan = { ...entry, status: "prepared", key, assetId, url };
    await reportRow(plan);
    await store(key, image);
    await prisma.$transaction(async (tx) => {
      if (entry.type === "asset") {
        const updated = await tx.mediaAsset.updateMany({
          where: { id: entry.id, secureUrl: entry.before.secureUrl, cloudinaryPublicId: entry.before.cloudinaryPublicId },
          data: { cloudinaryPublicId: `r2/${key}`, secureUrl: url },
        });
        if (updated.count !== 1) throw new Error("Media was modified during migration");
        if (entry.proof) await tx.profile.updateMany({
          where: { paymentProofMediaId: entry.id, paymentProofUrl: entry.before.secureUrl },
          data: { paymentProofUrl: url },
        });
      } else {
        await tx.mediaAsset.create({ data: {
          id: assetId, cloudinaryPublicId: `r2/${key}`, assetId: `r2-${assetId}`, secureUrl: url,
          resourceType: "IMAGE", format: "webp", bytes: image.data.length,
          width: image.info.width, height: image.info.height, folder: entry.folder,
          tags: ["category"], altText: entry.altText,
        } });
        const updated = await tx.category.updateMany({
          where: { id: entry.id, imageUrl: entry.before.secureUrl }, data: { imageUrl: url },
        });
        if (updated.count !== 1) throw new Error("Category was modified during migration");
      }
    });
    await reportRow({ type: entry.type, id: entry.id, assetId, status: "applied" });
  } catch (error) {
    await reportRow({ type: entry.type, id: entry.id, key: plan?.key, status: "failed", error: error.name || "Error" });
    process.exitCode = 1;
  }
}

async function rollback() {
  const rows = (await readFile(report, "utf8")).trim().split("\n").filter(Boolean).map(JSON.parse);
  for (const item of rows.filter(({ status }) => status === "prepared").reverse()) {
    await prisma.$transaction(async (tx) => {
      if (item.type === "asset") {
        await tx.mediaAsset.updateMany({
          where: { id: item.id, secureUrl: item.url, cloudinaryPublicId: `r2/${item.key}` }, data: item.before,
        });
        if (item.proof) await tx.profile.updateMany({
          where: { paymentProofMediaId: item.id, paymentProofUrl: item.url },
          data: { paymentProofUrl: item.before.secureUrl },
        });
      } else {
        await tx.category.updateMany({
          where: { id: item.id, imageUrl: item.url }, data: { imageUrl: item.before.secureUrl },
        });
      }
    });
  }
  console.log("Rollback finished. Both providers' objects were retained.");
}

async function run() {
  if (mode === "--rollback") return rollback();
  if (mode === "--apply") {
    const origin = new URL(process.env.MEDIA_API_URL);
    if (!["https:", "http:"].includes(origin.protocol)) throw new Error("MEDIA_API_URL must be an HTTP(S) origin");
  }
  await writeFile(report, "", { flag: "wx", mode: 0o600 });
  const assets = await prisma.mediaAsset.findMany({
    where: { secureUrl: legacy, OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] },
    select: { id: true, cloudinaryPublicId: true, secureUrl: true, resourceType: true, createdById: true, profiles: { take: 1, select: { profileId: true } } },
  });
  for (const asset of assets) {
    const proof = await prisma.profile.findFirst({
      where: { paymentProofMediaId: asset.id }, select: { id: true, ownerId: true },
    });
    const owner = asset.createdById || proof?.ownerId || "legacy";
    const folder = proof ? `payments/${owner}/${proof.id}` : `profiles/${owner}`;
    await migrate({ type: "asset", id: asset.id, folder, proof: Boolean(proof),
      before: { secureUrl: asset.secureUrl, cloudinaryPublicId: asset.cloudinaryPublicId },
      skip: asset.resourceType !== "IMAGE" || (!asset.profiles.length && !proof) ? "Unlinked or non-image media requires review" : undefined });
  }
  const categories = await prisma.category.findMany({
    where: { imageUrl: legacy }, select: { id: true, name: true, imageUrl: true },
  });
  for (const category of categories) {
    await migrate({ type: "category", id: category.id, folder: `categories/${category.id}`, altText: category.name,
      before: { secureUrl: category.imageUrl } });
  }
  const [settings, pages, blogs] = await Promise.all([
    prisma.siteSetting.findMany({ select: { key: true, value: true } }),
    prisma.page.findMany({ select: { id: true, sections: true } }),
    prisma.blogPost.findMany({ select: { id: true, content: true } }),
  ]);
  for (const [type, documents] of [["setting", settings], ["page", pages], ["blog", blogs]]) {
    for (const document of documents) if (JSON.stringify(document).includes("res.cloudinary.com")) {
      await reportRow({ type, id: document.id ?? document.key, status: "review", skip: "Embedded legacy URL retained" });
    }
  }
  console.log(`Migration ${mode} report saved to ${report}`);
}

run().catch((error) => { console.error(error.name, error.code || "Migration failed"); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
