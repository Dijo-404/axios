import { useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { MerchantAccess, useCanSign } from '@/components/merchant'
import { TxOutcome, useTx } from '@/components/tx-button'
import { Button, H1, Link, Muted, Notice, Screen } from '@/components/ui'
import { color, font, radius } from '@/constants/theme'
import { useLatestProposal, useMerchant, useRunMarketWatch, type ProposalView } from '@/features/axios'
import { formatTusdc } from '@/lib/format'
import { formatError } from '@/utils/format-error'

const ACTION_WORDS: Record<string, [string, string]> = {
  propose: ['proposal', 'proposals'],
  attest: ['price attested', 'prices attested'],
  skip: ['skipped', 'skipped'],
}

/** "Checked 3 listings: 1 proposal, 1 price attested, 1 skipped." */
function summary(counts: Record<string, number>): string {
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  if (total === 0) return 'Market Watch ran: no listings on the watchlist.'
  const parts = Object.entries(counts).map(([action, n]) => {
    const [one, many] = ACTION_WORDS[action] ?? [action, action]
    return `${n} ${n === 1 ? one : many}`
  })
  return `Checked ${total} listing${total === 1 ? '' : 's'}: ${parts.join(', ')}.`
}

/** Merchant mode: run Market Watch on demand and approve its newest proposal. */
export default function AgentScreen() {
  const merchant = useMerchant()
  const proposal = useLatestProposal()
  const runNow = useRunMarketWatch()
  const authority = merchant.data?.merchant.authority.toBase58() ?? null
  const canSign = useCanSign(authority)
  const [running, setRunning] = useState(false)
  const [ran, setRan] = useState<{ ok: true; text: string } | { ok: false; error: string } | null>(null)

  async function run() {
    setRunning(true)
    setRan(null)
    try {
      setRan({ ok: true, text: summary(await runNow()) })
    } catch (e) {
      setRan({ ok: false, error: formatError(e) })
    } finally {
      setRunning(false)
    }
  }

  return (
    <Screen onRefresh={() => void proposal.refetch()} refreshing={proposal.isRefetching}>
      <View style={{ gap: 8 }}>
        <H1>Market Watch</H1>
        <Muted>
          An AI agent compares rival listings with your price and can propose a cut. Nothing changes until you approve.
        </Muted>
      </View>

      {merchant.data ? (
        <MerchantAccess authority={authority} />
      ) : merchant.error ? (
        // Without the merchant nothing here can be signed; say why instead of leaving a dead button.
        <Notice tone="error">Could not read the merchant from devnet: {formatError(merchant.error)}</Notice>
      ) : null}

      <View style={{ gap: 10 }}>
        <Button
          title={running ? 'Running… up to a minute' : 'Run Market Watch'}
          onPress={() => void run()}
          disabled={!canSign || running}
        />
        <Muted style={{ fontSize: 13 }}>Your wallet signs a one-time message to prove you are the merchant.</Muted>
        {ran ? <Notice tone={ran.ok ? 'success' : 'error'}>{ran.ok ? ran.text : ran.error}</Notice> : null}
      </View>

      {proposal.isPending ? (
        <ActivityIndicator
          color={color.ink}
          style={{ marginTop: 24 }}
          accessibilityLabel="Loading the latest proposal"
        />
      ) : proposal.error ? (
        <Notice tone="error">Could not read the agent log: {formatError(proposal.error)}</Notice>
      ) : !proposal.data ? (
        <View style={styles.card}>
          <Text style={styles.kicker}>Latest proposal</Text>
          <Text style={styles.body}>No proposal yet. A cheaper rival listing produces one.</Text>
        </View>
      ) : (
        // Keyed by proposal: a new one starts with no tx outcome from the last.
        <ProposalCard
          key={proposal.data.key}
          p={proposal.data}
          price={merchant.data?.product.price ?? null}
          canSign={canSign}
        />
      )}
    </Screen>
  )
}

function ProposalCard({ p, price, canSign }: { p: ProposalView; price: bigint | null; canSign: boolean }) {
  const { busy, outcome, run } = useTx()
  // The set-price route takes whole cents; a sub-cent proposal would be rounded, so it is approved on the web.
  const exact = p.newPrice % 10_000n === 0n
  const n = p.receiptsAffected
  return (
    <View style={styles.card}>
      <Text style={styles.kicker}>Latest proposal</Text>
      <Text style={styles.amount} accessibilityLabel={`Proposed price ${formatTusdc(p.newPrice)} tUSDC`}>
        {formatTusdc(p.newPrice)}
        <Text style={styles.unit}> tUSDC</Text>
      </Text>
      <Text style={styles.body}>
        Cutting to {formatTusdc(p.newPrice)} cost {formatTusdc(p.exposure)} tUSDC across {n} open receipt
        {n === 1 ? '' : 's'} when the agent ran.
      </Text>
      <Text style={styles.body}>{p.rationale}</Text>
      {p.url ? <Link title={p.title ?? 'Rival listing'} url={p.url} tint={color.ink} /> : null}

      <Button
        title={busy ? 'Waiting for wallet…' : `Approve: set price to ${formatTusdc(p.newPrice)}`}
        disabled={!canSign || busy || !exact || price === null || price === p.newPrice}
        onPress={() => void run('/api/merchant/set-price', { price: formatTusdc(p.newPrice) })}
      />
      {price === p.newPrice ? <Text style={styles.body}>The price is already {formatTusdc(price)}.</Text> : null}
      {!exact ? <Text style={styles.body}>This proposal is below a cent; approve it on the web dashboard.</Text> : null}
      <TxOutcome outcome={outcome} done={`Price set to ${formatTusdc(p.newPrice)} tUSDC.`} />
    </View>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: color.lavender, borderRadius: radius.feature, padding: 28, gap: 12 },
  kicker: { fontSize: 14, color: color.ink },
  amount: { ...font.hero, fontSize: 52, color: color.ink },
  unit: { fontSize: 18, letterSpacing: 0 },
  body: { fontSize: 15, lineHeight: 22, color: color.ink },
})
