import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { Alert, StyleSheet, Text, View } from 'react-native'
import { color, radius } from '@/constants/theme'
import { shortKey } from '@/lib/format'
import { detectRole } from '@/lib/role'
import { formatError } from '@/utils/format-error'
import { Button } from './ui'

/** True when the connected wallet is Merchant.authority, the only wallet the program lets set prices. */
export function useCanSign(authority: string | null): boolean {
  const { account } = useMobileWallet()
  return detectRole(account?.address.toBase58() ?? null, authority) === 'merchant'
}

export function ReadOnlyNote({ authority }: { authority: string | null }) {
  return (
    <View style={styles.note} accessibilityLiveRegion="polite">
      <Text style={styles.text}>
        This wallet isn&apos;t the merchant ({authority ? shortKey(authority) : '…'}). Merchant mode is read-only;
        connect the merchant wallet to set prices or approve.
      </Text>
    </View>
  )
}

/** Nothing for the authority; a connect button with no wallet; the read-only note for any other wallet. */
export function MerchantAccess({ authority }: { authority: string | null }) {
  const { account, connect } = useMobileWallet()
  const canSign = useCanSign(authority)
  if (canSign) return null
  if (account) return <ReadOnlyNote authority={authority} />
  return (
    <View style={styles.note}>
      <Text style={styles.text}>
        Read-only until you connect the merchant wallet{authority ? ` (${shortKey(authority)})` : ''}.
      </Text>
      <Button
        title="Connect merchant wallet"
        onPress={() => connect().catch((e) => Alert.alert('Wallet not connected', formatError(e)))}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  note: { backgroundColor: color.surfaceCard, borderRadius: radius.input, padding: 14, gap: 12 },
  text: { fontSize: 15, lineHeight: 21, color: color.ink },
})
