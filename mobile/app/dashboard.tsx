import { useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native'
import { MerchantAccess, SessionKeyCard, useCanSign } from '@/components/merchant'
import { TxOutcome, useTx } from '@/components/tx-button'
import { Button, Card, H1, Link, Muted, Notice, Screen, s } from '@/components/ui'
import { color, font, radius } from '@/constants/theme'
import { useMerchant, useSession } from '@/features/axios'
import { explorerAddress, formatTusdc, parsePrice } from '@/lib/format'
import { formatError } from '@/utils/format-error'

// Demo 0:35: cut to 16, then straight back to 20 (same presets as the web dashboard).
const PRESETS = [16_000_000n, 20_000_000n]

export default function DashboardScreen() {
  const { data, error, isPending, refetch, isRefetching } = useMerchant()
  const authority = data?.merchant.authority.toBase58() ?? null
  const canSign = useCanSign(authority)
  const { data: session } = useSession()

  return (
    <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
      <View style={{ gap: 8 }}>
        <H1>Dashboard</H1>
        <Muted>Live from devnet. Amounts in tUSDC.</Muted>
      </View>

      {isPending ? (
        <ActivityIndicator color={color.ink} style={{ marginTop: 48 }} accessibilityLabel="Loading the merchant" />
      ) : error || !data ? (
        <Notice tone="error">Could not read the merchant from devnet: {formatError(error)}</Notice>
      ) : (
        <>
          <View style={styles.vault}>
            <Text style={styles.vaultLabel}>Vault</Text>
            <Text style={styles.vaultAmount} accessibilityLabel={`Vault ${formatTusdc(data.vault)} tUSDC`}>
              {formatTusdc(data.vault)}
              <Text style={styles.unit}> tUSDC</Text>
            </Text>
            <Text style={styles.vaultBody}>
              Pays every rebate. Each purchase reserves its maximum rebate here until it is claimed or expires.
            </Text>
            <View style={styles.vaultStats}>
              <Stat label="Reserved" value={data.merchant.reserved} />
              <Stat label="Available" value={data.vault - data.merchant.reserved} />
              <Stat label="Total paid" value={data.merchant.totalPaid} />
            </View>
          </View>

          {!canSign && session && session.status !== 'ended' ? (
            <SessionKeyCard price={data.product.price} session={session} />
          ) : (
            <MerchantAccess authority={authority} />
          )}
          <PriceControls price={data.product.price} sku={data.product.sku} canSign={canSign} />
          <Link title="Merchant on Solana Explorer" url={explorerAddress(data.key.toBase58())} />
        </>
      )}
    </Screen>
  )
}

function Stat({ label, value }: { label: string; value: bigint }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label} ${formatTusdc(value)} tUSDC`}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{formatTusdc(value)}</Text>
    </View>
  )
}

function PriceControls({ price, sku, canSign }: { price: bigint; sku: string; canSign: boolean }) {
  const { busy, outcome, run } = useTx()
  const [text, setText] = useState('')
  const typed = parsePrice(text)
  // set_price of the current price fails on-chain (InvalidPrice), so it is never offered.
  const can = (v: bigint | null): v is bigint => canSign && !busy && v !== null && v !== price
  const set = (v: bigint) => void run('/api/merchant/set-price', { price: formatTusdc(v) })
  const hint = !text.trim()
    ? null
    : typed === null
      ? 'Enter a price above 0 with at most 2 decimals, up to 1000000.'
      : typed === price
        ? `The price is already ${formatTusdc(price)}.`
        : null

  return (
    <Card>
      <View style={{ gap: 4 }}>
        <Text style={styles.cardLabel}>{sku} price</Text>
        <Text style={styles.price} accessibilityLabel={`Current price ${formatTusdc(price)} tUSDC`}>
          {formatTusdc(price)}
          <Text style={styles.priceUnit}> tUSDC</Text>
        </Text>
      </View>

      <View style={styles.row}>
        {PRESETS.map((v) => (
          <View key={v.toString()} style={{ flex: 1 }}>
            <Button title={formatTusdc(v)} variant="secondary" disabled={!can(v)} onPress={() => set(v)} />
          </View>
        ))}
      </View>

      <View style={{ gap: 6 }}>
        <Text style={styles.cardLabel} nativeID="price-label">
          New price (tUSDC)
        </Text>
        <View style={styles.row}>
          <TextInput
            style={[s.input, !canSign && { opacity: 0.45 }]}
            value={text}
            onChangeText={setText}
            editable={canSign && !busy}
            keyboardType="decimal-pad"
            placeholder="18.50"
            placeholderTextColor={color.muted}
            accessibilityLabel="New price in tUSDC"
            accessibilityLabelledBy="price-label"
            returnKeyType="done"
            onSubmitEditing={() => can(typed) && set(typed)}
          />
          <Button title="Set price" disabled={!can(typed)} onPress={() => can(typed) && set(typed)} />
        </View>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>

      {busy ? <Muted>Waiting for wallet…</Muted> : null}
      <TxOutcome outcome={outcome} done="Price set. Buyers who paid more can claim the difference." />
      <Muted style={{ fontSize: 13 }}>Every change adds a permanent price point on-chain.</Muted>
    </Card>
  )
}

const styles = StyleSheet.create({
  vault: { backgroundColor: color.teal, borderRadius: radius.feature, padding: 28, gap: 12 },
  vaultLabel: { color: color.onDarkMuted, fontSize: 14 },
  vaultAmount: { ...font.hero, fontSize: 52, color: color.onDark },
  unit: { fontSize: 18, letterSpacing: 0, color: color.onDarkMuted },
  vaultBody: { color: color.onDark, fontSize: 15, lineHeight: 22 },
  vaultStats: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  stat: { flex: 1, gap: 4 },
  statLabel: { color: color.onDarkMuted, fontSize: 13 },
  statValue: { fontFamily: font.mono, fontSize: 18, color: color.onDark },
  cardLabel: { fontSize: 14, color: color.muted },
  price: { ...font.hero, fontSize: 48, color: color.ink },
  priceUnit: { fontSize: 18, color: color.muted, letterSpacing: 0 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  hint: { fontSize: 14, color: color.error },
})
