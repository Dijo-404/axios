import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import * as Notifications from 'expo-notifications'
import { router } from 'expo-router'
import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import { newlyClaimable } from '@/lib/alerts'
import { formatTusdc } from '@/lib/format'
import { useReceipts } from './axios'
import { accountKey } from '@/lib/wallet'

const CHANNEL = 'price-drops'

// The app is open when these fire, so show them as heads-up banners in the foreground too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

/**
 * Local notification when one of the connected buyer's receipts becomes claimable while the app is open
 * (useReceipts polls every 25 s in the foreground and refetches on resume). Tapping it opens My receipts.
 */
export function ClaimAlerts() {
  const { account } = useMobileWallet()
  const { data } = useReceipts(accountKey(account) ?? undefined)
  const seen = useRef<{ owner: string | undefined; amounts: Map<string, bigint> | null }>({
    owner: undefined,
    amounts: null,
  })

  useEffect(() => {
    void (async () => {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(CHANNEL, {
          name: 'Price-drop alerts',
          importance: Notifications.AndroidImportance.HIGH,
        })
      }
      await Notifications.requestPermissionsAsync()
    })()

    const open = (n: Notifications.Notification) => {
      if (n.request.content.data?.screen === 'receipts') router.navigate('/receipts')
    }
    const launched = Notifications.getLastNotificationResponse()
    if (launched) open(launched.notification)
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification))
    return () => sub.remove()
  }, [])

  useEffect(() => {
    const owner = accountKey(account)?.toBase58()
    if (!data || !owner) return
    // A different wallet starts a new baseline.
    const prev = seen.current.owner === owner ? seen.current.amounts : null
    const next = new Map(data.map((r) => [r.key, r.amount]))
    for (const [, amount] of newlyClaimable(prev, next)) {
      void Notifications.scheduleNotificationAsync({
        content: {
          title: 'Price dropped',
          body: `You're owed ${formatTusdc(amount)} tUSDC. Tap to claim.`,
          data: { screen: 'receipts' },
        },
        trigger: { channelId: CHANNEL },
      })
    }
    seen.current = { owner, amounts: next }
  }, [data, account])

  return null
}
