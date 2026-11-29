import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useState } from 'react'
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native'
import { color, radius } from '@/constants/theme'
import { formatDuration, formatTusdc, parsePrice, shortKey } from '@/lib/format'
import { detectRole } from '@/lib/role'
import { sessionCutHint, sessionLowest, type SessionView } from '@/lib/session'
import { formatError } from '@/utils/format-error'
import { TxOutcome, useTx } from './tx-button'
import { Button, Card, Field, Muted, s } from './ui'
import { accountKey } from '@/lib/wallet'

/** True when the connected wallet is Merchant.authority, the only wallet the program lets set prices. */
export function useCanSign(authority: string | null): boolean {
  const { account } = useMobileWallet()
  return detectRole(accountKey(account)?.toBase58() ?? null, authority) === 'merchant'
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

/** For a wallet the merchant granted a PriceSession: bounded price cuts signed by this phone, no authority needed. */
export function SessionKeyCard({ price, session }: { price: bigint; session: SessionView }) {
  const { busy, outcome, run } = useTx()
  const [text, setText] = useState('')
  const typed = parsePrice(text)
  const ready = session.status === 'ready'
  const hint = !text.trim()
    ? null
    : typed === null
      ? 'Enter a price above 0 with at most 2 decimals.'
      : sessionCutHint(session, price, typed)
  const can = (v: bigint | null): v is bigint => ready && !busy && v !== null && !sessionCutHint(session, price, v)
  const cut = () => can(typed) && void run('/api/merchant/set-price-session', { price: formatTusdc(typed) })
  const expires = new Date(session.expiresAt * 1000).toLocaleString()

  return (
    <Card>
      <View style={{ gap: 4 }}>
        <Text style={styles.label}>Session key</Text>
        <Text style={styles.text}>
          The merchant let this wallet cut the price within these bounds. It can never raise it.
        </Text>
      </View>
      <View style={styles.grid}>
        <Field label="Max cut" value={`${session.maxCutBps / 100}%`} />
        <Field label="Floor" value={formatTusdc(session.minPrice)} unit="tUSDC" />
        <Field label="Can cut to" value={formatTusdc(sessionLowest(session, price))} unit="tUSDC" />
        <Field label="Cooldown" value={session.cooldownSecs ? formatDuration(BigInt(session.cooldownSecs)) : 'None'} />
        <Field label="Uses" value={session.maxUses ? `${session.uses} of ${session.maxUses}` : `${session.uses}`} />
      </View>
      <Muted style={{ fontSize: 13 }}>Expires {expires}</Muted>

      <View style={{ gap: 6 }}>
        <Text style={styles.label} nativeID="session-price-label">
          New price (tUSDC)
        </Text>
        <View style={styles.row}>
          <TextInput
            style={[s.input, !ready && { opacity: 0.45 }]}
            value={text}
            onChangeText={setText}
            editable={ready && !busy}
            keyboardType="decimal-pad"
            placeholder={formatTusdc(sessionLowest(session, price))}
            placeholderTextColor={color.muted}
            accessibilityLabel="New price in tUSDC"
            accessibilityLabelledBy="session-price-label"
            returnKeyType="done"
            onSubmitEditing={cut}
          />
          <Button title="Cut price" disabled={!can(typed)} onPress={cut} />
        </View>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        {!ready && session.reason ? <Muted>{session.reason}</Muted> : null}
      </View>

      {busy ? <Muted>Waiting for wallet…</Muted> : null}
      <TxOutcome
        outcome={outcome}
        done="Price cut with the session key. Buyers who paid more can claim the difference."
      />
    </Card>
  )
}

const styles = StyleSheet.create({
  label: { fontSize: 14, color: color.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  hint: { fontSize: 14, color: color.error },
  note: { backgroundColor: color.surfaceCard, borderRadius: radius.input, padding: 14, gap: 12 },
  text: { fontSize: 15, lineHeight: 21, color: color.ink },
})
