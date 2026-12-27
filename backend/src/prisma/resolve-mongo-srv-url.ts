import { resolveSrv, resolveTxt } from "node:dns/promises";

/** Resolve SRV records outside Prisma's Rust DNS parser, which rejects some hosts' resolv.conf options. */
export async function resolveMongoSrvUrl(databaseUrl: string): Promise<string> {
  if (!databaseUrl.startsWith("mongodb+srv://")) return databaseUrl;

  if (!URL.canParse(databaseUrl)) throw new Error("Invalid MongoDB SRV connection string");
  const uri = new URL(databaseUrl);
  const hostname = uri.hostname.replace(/\.$/, "").toLowerCase();
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(hostname) || uri.port || uri.hash) {
    throw new Error("Invalid MongoDB SRV hostname");
  }

  const srvOptions = [...uri.searchParams].filter(([key]) =>
    ["srvmaxhosts", "srvservicename"].includes(key.toLowerCase()),
  );
  // Keep native discovery for configurations that depend on custom SRV behavior.
  if (srvOptions.length > 0) return databaseUrl;

  const records = await resolveSrv(`_mongodb._tcp.${hostname}`);
  if (records.length === 0) throw new Error("MongoDB SRV lookup returned no servers");
  const parentDomain = hostname.split(".").length < 3 ? hostname : hostname.slice(hostname.indexOf(".") + 1);
  const hosts = records.map(({ name, port }) => {
    const target = name.replace(/\.$/, "").toLowerCase();
    if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(target) || !target.endsWith(`.${parentDomain}`) || !Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error("MongoDB SRV lookup returned an invalid server");
    }
    return `${target}:${port}`;
  });

  // MongoDB SRV TXT records supply defaults; explicit URI options take precedence.
  try {
    const txtRecords = await resolveTxt(hostname);
    if (txtRecords.length > 1) throw new Error("MongoDB SRV lookup returned multiple TXT records");
    if (txtRecords.length === 1) {
      const txtOptions = new URLSearchParams(txtRecords[0].join(""));
      for (const [key, value] of txtOptions) {
        if (!["authSource", "replicaSet", "loadBalanced"].includes(key)) {
          throw new Error("MongoDB SRV lookup returned an unsupported TXT option");
        }
        if (![...uri.searchParams.keys()].some((existing) => existing.toLowerCase() === key.toLowerCase())) {
          uri.searchParams.set(key, value);
        }
      }
    }
  } catch (error) {
    if (!(error instanceof Error && "code" in error && ["ENODATA", "ENOTFOUND"].includes(String(error.code)))) {
      throw error;
    }
  }

  if (![...uri.searchParams.keys()].some((key) => ["tls", "ssl"].includes(key.toLowerCase()))) {
    uri.searchParams.set("tls", "true");
  }

  const credentials = uri.username ? `${uri.username}${uri.password ? `:${uri.password}` : ""}@` : "";
  return `mongodb://${credentials}${hosts.join(",")}${uri.pathname || "/"}${uri.search}`;
}
