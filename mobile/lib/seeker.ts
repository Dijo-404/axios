import { getSeekerGenesisTokens } from '@solana-mobile/skr-genesis-token'
import {
  address,
  getAddressDecoder,
  getBase64Encoder,
  getU32Decoder,
  type GetMultipleAccountsApi,
  type GetTokenAccountsByOwnerApi,
  type Rpc,
} from '@solana/kit'

/** Mint authority of every Seeker Genesis Token (Solana Mobile docs); also its metadata pointer's authority. */
export const SGT_MINT_AUTHORITY = 'GT2zuHVaZQYZSyQMgJPLzvkmyztfyXg2NJunqFp4p3A4'
/** The SKR token (classic SPL Token, 6 decimals). */
export const SKR_MINT = address('SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3')

export type SeekerRpc = Rpc<GetMultipleAccountsApi & GetTokenAccountsByOwnerApi>

export type SeekerStatus = {
  /** Member numbers of the Seeker Genesis Tokens the wallet holds, lowest first; empty for a non-Seeker. */
  sgt: bigint[]
  /** SKR held, base units. */
  skr: bigint
}

/**
 * Seeker Genesis Tokens and SKR held by `owner`, read from mainnet. The official package checks Token-2022 group
 * membership and the metadata pointer (both the SGT group mint); this adds the documented mint-authority check.
 * Cosmetic only: a client-side answer can be patched, so never gate a reward on it. RPC failures throw.
 */
export async function seekerStatus(rpc: SeekerRpc, owner: string): Promise<SeekerStatus> {
  const wallet = address(owner)
  const [tokens, skr] = await Promise.all([
    getSeekerGenesisTokens(rpc, wallet),
    rpc.getTokenAccountsByOwner(wallet, { mint: SKR_MINT }, { encoding: 'jsonParsed' }).send(),
  ])
  let sgt: bigint[] = []
  if (tokens.length) {
    // shortcut: one request holds up to 100 mints; a wallet with more than 100 SGTs fails, and fails quietly.
    const keys = tokens.map((t) => t.mint)
    const mints = await rpc.getMultipleAccounts(keys, { encoding: 'base64' }).send()
    sgt = tokens
      .filter((_, i) => mintAuthority(mints.value[i]?.data[0]) === SGT_MINT_AUTHORITY)
      .map((t) => t.memberNumber)
  }
  return {
    sgt,
    skr: skr.value.reduce((sum, { account }) => sum + BigInt(account.data.parsed.info.tokenAmount.amount), 0n),
  }
}

/** A mint starts with `COption<Pubkey>` mint_authority: a u32 tag (1 = Some), then 32 bytes. */
function mintAuthority(base64: string | undefined): string | null {
  if (!base64) return null
  const bytes = getBase64Encoder().encode(base64)
  if (bytes.length < 36 || getU32Decoder().decode(bytes) !== 1) return null
  return getAddressDecoder().decode(bytes, 4)
}
