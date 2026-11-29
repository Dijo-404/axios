import { afterEach, describe, expect, it, vi } from "vitest";
import { serverRpcUrl } from "./rpc";

const DEVNET = "https://api.devnet.solana.com";

describe("serverRpcUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses a valid SERVER_RPC_URL, trimmed and unquoted", () => {
    vi.stubEnv("SERVER_RPC_URL", ' \n"https://devnet.example/?k=1"\n');
    expect(serverRpcUrl()).toBe("https://devnet.example/?k=1");
  });

  it("falls back to public devnet when SERVER_RPC_URL is not a URL", () => {
    vi.stubEnv("SERVER_RPC_URL", "just-a-key");
    vi.stubEnv("NEXT_PUBLIC_RPC_URL", "https://browser-only.example");
    expect(serverRpcUrl()).toBe(DEVNET);
  });

  it("uses a local validator URL from NEXT_PUBLIC_RPC_URL", () => {
    vi.stubEnv("SERVER_RPC_URL", "");
    vi.stubEnv("NEXT_PUBLIC_RPC_URL", "http://127.0.0.1:8899");
    expect(serverRpcUrl()).toBe("http://127.0.0.1:8899");
  });
});
