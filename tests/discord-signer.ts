import { createHash, createPrivateKey, createPublicKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Plays Discord's part in tests: signs a payload the way Discord does. The key is derived
 * from a fixed string, so there is no private key in the repo and nothing secret to leak.
 */
const seed = createHash("sha256").update("wflcheck test signing key").digest();
const privateKey = createPrivateKey({
  key: Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), seed]), // Ed25519 PKCS#8 header
  format: "der",
  type: "pkcs8",
});
export const TEST_PUBLIC_KEY = Buffer.from(createPublicKey(privateKey).export({ format: "jwk" }).x!, "base64url").toString("hex");

export function payload(name: "ping" | "wfl" | "value"): string {
  return readFileSync(join(process.cwd(), "tests/fixtures/discord", `${name}.json`), "utf8");
}

export function signedHeaders(body: string, timestamp = "1798000000"): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "X-Signature-Ed25519": sign(null, Buffer.from(timestamp + body), privateKey).toString("hex"),
    "X-Signature-Timestamp": timestamp,
  };
}
