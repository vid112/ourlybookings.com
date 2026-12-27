import { resolveSrv, resolveTxt } from "node:dns/promises";
import { resolveMongoSrvUrl } from "./resolve-mongo-srv-url";

jest.mock("node:dns/promises", () => ({ resolveSrv: jest.fn(), resolveTxt: jest.fn() }));

const srv = jest.mocked(resolveSrv);
const txt = jest.mocked(resolveTxt);

beforeEach(() => {
  jest.resetAllMocks();
});

test("leaves a standard MongoDB URL untouched", async () => {
  const url = "mongodb://localhost:27017/ourlybookings";
  await expect(resolveMongoSrvUrl(url)).resolves.toBe(url);
  expect(srv).not.toHaveBeenCalled();
});

test("expands SRV and TXT defaults while preserving credentials and explicit options", async () => {
  srv.mockResolvedValue([
    { name: "node-1.example.mongodb.net", port: 27017, priority: 0, weight: 0 },
    { name: "node-2.example.mongodb.net", port: 27018, priority: 0, weight: 0 },
  ]);
  txt.mockResolvedValue([["authSource=admin&replicaSet=atlas-1"]]);

  const result = await resolveMongoSrvUrl(
    "mongodb+srv://user:p%40ss@cluster.example.mongodb.net/ourly?authSource=custom&retryWrites=true",
  );
  expect(result).toBe(
    "mongodb://user:p%40ss@node-1.example.mongodb.net:27017,node-2.example.mongodb.net:27018/ourly?authSource=custom&retryWrites=true&replicaSet=atlas-1&tls=true",
  );
});

test("rejects SRV records outside the parent domain", async () => {
  srv.mockResolvedValue([{ name: "attacker.invalid", port: 27017, priority: 0, weight: 0 }]);
  await expect(resolveMongoSrvUrl("mongodb+srv://cluster.example.mongodb.net/ourly"))
    .rejects.toThrow("invalid server");
});

test("uses a standard seed list when the cluster has no TXT record", async () => {
  srv.mockResolvedValue([{ name: "node.example.mongodb.net", port: 27017, priority: 0, weight: 0 }]);
  txt.mockRejectedValue(Object.assign(new Error("No TXT record"), { code: "ENODATA" }));

  await expect(resolveMongoSrvUrl("mongodb+srv://cluster.example.mongodb.net?tls=false"))
    .resolves.toBe("mongodb://node.example.mongodb.net:27017/?tls=false");
});
