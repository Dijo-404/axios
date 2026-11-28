import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MobileWalletProvider } from '@wallet-ui/react-native-web3js'
import { PropsWithChildren } from 'react'
import { AppState } from 'react-native'
import { AppConfig } from '@/constants/app-config'
import { RoleProvider } from '@/features/role'

// MWA identity: the wallet shows this name and the icon at uri + icon.
const identity = { name: AppConfig.name, uri: AppConfig.apiBase, icon: 'icon.png' }
const queryClient = new QueryClient()

// React Query treats a foregrounded app as a focused window: refetch on resume, poll only while active.
focusManager.setEventListener((setFocused) => {
  const sub = AppState.addEventListener('change', (state) => setFocused(state === 'active'))
  return () => sub.remove()
})

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <MobileWalletProvider chain={AppConfig.chain} endpoint={AppConfig.rpc} identity={identity}>
        <RoleProvider>{children}</RoleProvider>
      </MobileWalletProvider>
    </QueryClientProvider>
  )
}
