import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { Card, Field, H1, Link, Muted, Notice, Screen, StatusChip } from '@/components/ui'
import { AppConfig } from '@/constants/app-config'
import { color, font } from '@/constants/theme'
import { useMerchant, useMerchantReceipts } from '@/features/axios'
import { explorerAddress, formatTusdc, shortKey } from '@/lib/format'
import { formatError } from '@/utils/format-error'

/** Merchant mode: every receipt of the store, read-only. */
export default function SalesScreen() {
  const merchant = useMerchant()
  const receipts = useMerchantReceipts(merchant.data?.key)
  const error = merchant.error ?? receipts.error
  const demoSku = merchant.data?.product.sku

  return (
    <Screen onRefresh={() => void receipts.refetch()} refreshing={receipts.isRefetching}>
      <View style={{ gap: 8 }}>
        <H1>Receipts</H1>
        <Muted>
          Every purchase from the store and the rebate it holds in the vault. Checks devnet every 25 seconds.
        </Muted>
      </View>

      {error ? (
        <Notice tone="error">Could not read receipts from devnet: {formatError(error)}</Notice>
      ) : !receipts.data ? (
        <ActivityIndicator color={color.ink} style={{ marginTop: 32 }} accessibilityLabel="Loading receipts" />
      ) : receipts.data.length === 0 ? (
        <Card>
          <Text style={styles.title}>No receipts yet</Text>
          <Muted>Each purchase shows up here with its reserved rebate.</Muted>
        </Card>
      ) : (
        receipts.data.map(({ key, receipt: r }) => (
          <Card key={key}>
            <View style={styles.head}>
              <Text style={styles.title}>
                {r.product.equals(AppConfig.product) && demoSku ? demoSku : shortKey(r.product)}
              </Text>
              <StatusChip status={r.status} />
            </View>
            <View style={styles.fields}>
              <Field label="Paid" value={formatTusdc(r.pricePaid)} unit="tUSDC" />
              <Field label="Reserved" value={formatTusdc(r.reserved)} unit="tUSDC" />
              <Field label="Paid out" value={formatTusdc(r.paid)} unit="tUSDC" />
              <Field label="Max rebate" value={formatTusdc(r.maxRebate)} unit="tUSDC" />
            </View>
            <Muted>
              Buyer <Text style={{ fontFamily: font.mono, color: color.ink }}>{shortKey(r.buyer)}</Text> on{' '}
              {new Date(Number(r.purchaseTs) * 1000).toLocaleString()}
            </Muted>
            <Link title={`Receipt ${shortKey(key)} on Explorer`} url={explorerAddress(key)} />
          </Card>
        ))
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { fontSize: 22, fontWeight: '500', letterSpacing: -0.6, color: color.ink },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
})
