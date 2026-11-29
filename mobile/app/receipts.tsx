import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useState } from 'react'
import { router } from 'expo-router'
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native'
import { TxButton } from '@/components/tx-button'
import { Button, Card, Field, H1, Link, Muted, Notice, Screen, StatusChip } from '@/components/ui'
import { color, font, radius } from '@/constants/theme'
import { useReceipts, type ReceiptView } from '@/features/axios'
import { explorerAddress, explorerTx, formatTusdc, shortKey } from '@/lib/format'
import { formatError } from '@/utils/format-error'
import { accountKey } from '@/lib/wallet'

export default function ReceiptsScreen() {
  const { account, connect } = useMobileWallet()
  const { data, error, isPending, refetch, isRefetching } = useReceipts(accountKey(account) ?? undefined)

  return (
    <Screen onRefresh={account ? () => void refetch() : undefined} refreshing={isRefetching}>
      <View style={{ gap: 8 }}>
        <H1>My receipts</H1>
        <Muted>Each purchase reserves its rebate on-chain. This list checks devnet every 25 seconds while open.</Muted>
      </View>

      {!account ? (
        <Button
          title="Connect wallet"
          onPress={() => connect().catch((e) => Alert.alert('Wallet not connected', formatError(e)))}
        />
      ) : isPending ? (
        <ActivityIndicator color={color.ink} style={{ marginTop: 32 }} accessibilityLabel="Loading receipts" />
      ) : error ? (
        <Notice tone="error">Could not read receipts from devnet: {formatError(error)}</Notice>
      ) : data.length === 0 ? (
        <Card>
          <Text style={styles.emptyTitle}>No receipts yet</Text>
          <Muted>Buy something in the shop and its price-drop guarantee shows up here.</Muted>
          <Button title="Go to the shop" variant="secondary" onPress={() => router.navigate('/')} />
        </Card>
      ) : (
        data.map((r) => <ReceiptCard key={r.key} view={r} />)
      )}
    </Screen>
  )
}

function ReceiptCard({ view: { key, receipt: r, sku, amount } }: { view: ReceiptView }) {
  const [claimed, setClaimed] = useState<string | null>(null)
  const claimable = r.status === 'open' && amount > 0n
  const until = new Date(Number(r.deadlineTs) * 1000).toLocaleString()
  return (
    <Card>
      <View style={styles.head}>
        <Text style={styles.sku}>{sku}</Text>
        <StatusChip status={claimable ? 'claimable' : r.status} />
      </View>
      <View style={styles.fields}>
        <Field label="Paid" value={formatTusdc(r.pricePaid)} unit="tUSDC" />
        <Field label="Rebate reserved" value={formatTusdc(r.reserved)} unit="tUSDC" />
        <Field label="Paid out" value={formatTusdc(r.paid)} unit="tUSDC" />
        <Field label="Max rebate" value={formatTusdc(r.maxRebate)} unit="tUSDC" />
      </View>

      {claimable ? (
        <View style={styles.claim}>
          <Text style={styles.claimLabel}>Claimable now</Text>
          <Text style={styles.claimAmount}>
            {formatTusdc(amount)}
            <Text style={styles.claimUnit}> tUSDC</Text>
          </Text>
          <TxButton
            title={`Claim ${formatTusdc(amount)} tUSDC`}
            path={`/api/actions/claim/${key}`}
            done="Claimed. The rebate is in your wallet."
            onSuccess={setClaimed}
          />
        </View>
      ) : (
        <Muted>
          {r.status === 'open' ? `Protected until ${until}. Nothing to claim yet.` : 'This guarantee is closed.'}
        </Muted>
      )}

      {claimed && !claimable ? (
        <View style={{ gap: 4 }}>
          <Notice tone="success">Claimed. The rebate is in your wallet.</Notice>
          <Link title="View the claim on Solana Explorer" url={explorerTx(claimed)} />
        </View>
      ) : null}

      <Link title={`Receipt ${shortKey(key)} on Explorer`} url={explorerAddress(key)} />
    </Card>
  )
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sku: { fontSize: 22, fontWeight: '500', letterSpacing: -0.6, color: color.ink },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  claim: { backgroundColor: color.mint, borderRadius: radius.feature, padding: 20, gap: 8 },
  claimLabel: { fontSize: 14, color: color.ink },
  claimAmount: { ...font.hero, fontSize: 44, color: color.ink, marginBottom: 8 },
  claimUnit: { fontSize: 16, letterSpacing: 0 },
  emptyTitle: { fontSize: 20, fontWeight: '500', color: color.ink },
})
