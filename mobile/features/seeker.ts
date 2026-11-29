import { createSolanaRpc } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { AppConfig } from '@/constants/app-config'
import { seekerStatus, type SeekerStatus } from '@/lib/seeker'
import { accountKey } from '@/lib/wallet'

const rpc = createSolanaRpc(AppConfig.mainnetRpc)
/** One mainnet read per wallet per session; a failed read is dropped so the next mount retries. */
const cache = new Map<string, Promise<SeekerStatus>>()

function cached(owner: string): Promise<SeekerStatus> {
  let status = cache.get(owner)
  if (!status) {
    status = seekerStatus(rpc, owner)
    cache.set(owner, status)
    status.catch(() => cache.delete(owner))
  }
  return status
}

/** The connected wallet's Seeker Genesis Tokens and SKR. `data` stays undefined while loading or after an RPC failure. */
export function useSeeker() {
  const { account } = useMobileWallet()
  const owner = accountKey(account)?.toBase58()
  return useQuery({
    queryKey: ['seeker', owner],
    enabled: !!owner,
    staleTime: Infinity,
    retry: false,
    queryFn: () => cached(owner!),
  })
}
