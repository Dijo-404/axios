/** POST the Solana Pay transaction request (`/api/pay/[product]`) for `account`: an unsigned `buy` and its message. */
export async function fetchPayTx(
  product: string,
  account: string,
  fetchTx: typeof fetch = fetch,
): Promise<{ transaction: string; message: string }> {
  const res = await fetchTx(`/api/pay/${product}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ account }),
  });
  const body = (await res.json().catch(() => ({}))) as { transaction?: unknown; message?: unknown };
  if (!res.ok || typeof body.transaction !== "string") {
    throw new Error((typeof body.message === "string" && body.message) || `Checkout failed (${res.status})`);
  }
  return { transaction: body.transaction, message: String(body.message ?? "") };
}

/** Build the buy for the signer's own address, have Pollar's wallet sign it (base64 in and out), send it. Returns the signature. */
export async function pollarBuy(p: {
  product: string;
  account: string;
  fetchTx?: typeof fetch;
  sign: (base64: string) => Promise<string>;
  send: (signedBase64: string) => Promise<string>;
}): Promise<string> {
  const { transaction } = await fetchPayTx(p.product, p.account, p.fetchTx);
  return p.send(await p.sign(transaction));
}
