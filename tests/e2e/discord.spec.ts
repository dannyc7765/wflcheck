import { expect, test } from "@playwright/test";
import { payload, signedHeaders } from "../discord-signer";

const URL = "/api/discord/interactions";

test("the Discord endpoint answers signed commands from the real catalog, and links to a working page", async ({ request }) => {
  const send = (body: string, headers = signedHeaders(body)) => request.post(URL, { data: Buffer.from(body), headers });

  expect(await (await send(payload("ping"))).json()).toEqual({ type: 1 });

  const started = Date.now();
  const wfl = await (await send(payload("wfl"))).json();
  expect(Date.now() - started).toBeLessThan(3000); // Discord's deadline
  expect(wfl.data.content).toMatch(/^W\/F\/L check: WIN/);
  const link = wfl.data.content.split("\n").at(-1);
  expect((await request.get(link)).status()).toBe(200);

  const value = await (await send(payload("value"))).json();
  expect(value.data.content).toMatch(/^Olympus Wings: no price data yet/);

  const tampered = payload("wfl").replace("grey evil", "moon");
  expect((await send(tampered, signedHeaders(payload("wfl")))).status()).toBe(401);
});
