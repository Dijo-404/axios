import { describe, expect, it, vi } from "vitest";
import { pollarBuy } from "./pollarBuy";

const json = (status: number, body: unknown) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));

describe("pollarBuy", () => {
  it("builds for the signer's address and sends exactly the signed bytes", async () => {
    const fetchTx = json(200, { transaction: "unsigned-b64", message: "Buy X" });
    const sign = vi.fn(async (tx: string) => `signed(${tx})`);
    const send = vi.fn(async () => "sig");

    const sig = await pollarBuy({ product: "Prod1", account: "Signer1", fetchTx, sign, send });

    expect(sig).toBe("sig");
    const [url, init] = fetchTx.mock.calls[0];
    expect(url).toBe("/api/pay/Prod1");
    expect(JSON.parse(init!.body as string)).toEqual({ account: "Signer1" });
    expect(sign).toHaveBeenCalledWith("unsigned-b64");
    expect(send).toHaveBeenCalledWith("signed(unsigned-b64)");
  });

  it("surfaces the route's error message and signs nothing", async () => {
    const sign = vi.fn(async (tx: string) => tx);
    const send = vi.fn(async () => "sig");

    await expect(
      pollarBuy({ product: "P", account: "A", fetchTx: json(400, { message: "This product is not on sale" }), sign, send }),
    ).rejects.toThrow("This product is not on sale");
    expect(sign).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});
