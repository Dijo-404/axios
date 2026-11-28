import { getAddressDecoder, getAddressEncoder, getBase64Decoder, getBase64Encoder } from '@solana/kit'
import { seekerStatus, SKR_MINT, type SeekerRpc } from './seeker'

const TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
const addr = (fill: number) => getAddressDecoder().decode(new Uint8Array(32).fill(fill))
const WALLET = addr(7)
const OTHER = addr(9)

// Mainnet mint 5mXbkqKz883aufhAsx3p5Z1NcvD2ppZbdTTznM6oUKLj (Seeker Genesis Token #20), base64 as getAccountInfo returns it.
const SGT_MINT = '5mXbkqKz883aufhAsx3p5Z1NcvD2ppZbdTTznM6oUKLj'
const SGT_DATA =
  'AQAAAOWKqhdAvydh2LouHq0lKwjraNJka0hmiNGggbQhTCm9AQAAAAAAAAAAAQEAAADliqoXQL8nYdi6Lh6tJSsI62jSZGtIZojRoIG0IUwpvQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAARIAQADliqoXQL8nYdi6Lh6tJSsI62jSZGtIZojRoIG0IUwpveWJkm0XmBofiHcH5IkGhI6YGUP+gVGTmnUrqnPiEJ7pDAAgAOWKqhdAvydh2LouHq0lKwjraNJka0hmiNGggbQhTCm9AwAgAOWKqhdAvydh2LouHq0lKwjraNJka0hmiNGggbQhTCm9FgBAAOWKqhdAvydh2LouHq0lKwjraNJka0hmiNGggbQhTCm9Rtbm56e2Wpp6IcN4mzsGGaAfQo0zuMd+o6vhmFUcUrgXAEgARtbm56e2Wpp6IcN4mzsGGaAfQo0zuMd+o6vhmFUcUrjliZJtF5gaH4h3B+SJBoSOmBlD/oFRk5p1K6pz4hCe6RQAAAAAAAAA'
// Byte offsets in SGT_DATA: mint_authority (after the u32 COption tag), and the TokenGroupMember extension's group.
const MINT_AUTHORITY_AT = 4
const MEMBER_GROUP_AT = 410

/** SGT_DATA with the 32 bytes at `at` replaced by OTHER. */
function patched(at: number): string {
  const bytes = new Uint8Array(getBase64Encoder().encode(SGT_DATA))
  bytes.set(getAddressEncoder().encode(OTHER), at)
  return getBase64Decoder().decode(bytes)
}

const tokenAccount = (mint: string, amount: string, i: number) => ({
  pubkey: addr(100 + i),
  account: { data: { parsed: { info: { mint, tokenAmount: { amount } } } } },
})

/** A mainnet RPC that answers from fixtures: Token-2022 holdings, mint data by address, SKR token account amounts. */
function fakeRpc(t22: { mint: string; amount: string }[], mints: Record<string, string>, skr: string[] = []) {
  const multiple = jest.fn((keys: string[]) => ({
    send: async () => ({
      value: keys.map((k) => (mints[k] ? { owner: TOKEN_2022, data: [mints[k], 'base64'] } : null)),
    }),
  }))
  const rpc = {
    getTokenAccountsByOwner: (_owner: string, filter: { mint?: string }) => ({
      send: async () => ({
        value: filter.mint
          ? skr.map((a, i) => tokenAccount(SKR_MINT, a, i))
          : t22.map((h, i) => tokenAccount(h.mint, h.amount, i)),
      }),
    }),
    getMultipleAccounts: multiple,
  }
  return { rpc: rpc as unknown as SeekerRpc, multiple }
}

describe('seekerStatus', () => {
  it('verifies a real Seeker Genesis Token and sums SKR', async () => {
    const { rpc } = fakeRpc([{ mint: SGT_MINT, amount: '1' }], { [SGT_MINT]: SGT_DATA }, ['1500000', '250000'])
    expect(await seekerStatus(rpc, WALLET)).toEqual({ sgt: [20n], skr: 1_750_000n })
  })

  it('finds nothing in a wallet without Token-2022 accounts', async () => {
    const { rpc, multiple } = fakeRpc([], {})
    expect(await seekerStatus(rpc, WALLET)).toEqual({ sgt: [], skr: 0n })
    expect(multiple).not.toHaveBeenCalled()
  })

  it('skips an SGT the wallet has sent away (zero balance)', async () => {
    const { rpc } = fakeRpc([{ mint: SGT_MINT, amount: '0' }], { [SGT_MINT]: SGT_DATA })
    expect((await seekerStatus(rpc, WALLET)).sgt).toEqual([])
  })

  it('rejects a mint whose group member points at another group', async () => {
    const { rpc } = fakeRpc([{ mint: SGT_MINT, amount: '1' }], { [SGT_MINT]: patched(MEMBER_GROUP_AT) })
    expect((await seekerStatus(rpc, WALLET)).sgt).toEqual([])
  })

  it('rejects a mint with the wrong mint authority', async () => {
    const { rpc } = fakeRpc([{ mint: SGT_MINT, amount: '1' }], { [SGT_MINT]: patched(MINT_AUTHORITY_AT) })
    expect((await seekerStatus(rpc, WALLET)).sgt).toEqual([])
  })

  it('throws when the RPC fails, so the caller can stay quiet instead of saying "not a Seeker"', async () => {
    const { rpc } = fakeRpc([], {})
    rpc.getTokenAccountsByOwner = (() => ({
      send: async () => {
        throw new Error('429 Too Many Requests')
      },
    })) as unknown as SeekerRpc['getTokenAccountsByOwner']
    await expect(seekerStatus(rpc, WALLET)).rejects.toThrow('429')
  })
})
