import { useState } from 'react'
import { View } from 'react-native'
import { useServerTx } from '@/features/axios'
import { explorerTx } from '@/lib/format'
import { formatError } from '@/utils/format-error'
import { Button, Link, Notice } from './ui'

type Outcome = { ok: true; signature: string; message: string } | { ok: false; error: string }

/** Run a server-built transaction (see useServerTx) and keep its outcome for TxOutcome. */
export function useTx(onSuccess?: (signature: string) => void) {
  const send = useServerTx()
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  async function run(path: string, body?: Record<string, unknown>) {
    setBusy(true)
    setOutcome(null)
    try {
      const result = await send(path, body)
      setOutcome({ ok: true, ...result })
      onSuccess?.(result.signature)
    } catch (e) {
      setOutcome({ ok: false, error: formatError(e) })
    } finally {
      setBusy(false)
    }
  }

  return { busy, outcome, run }
}

/** The error, or `done` with the Explorer link, under a transaction control. */
export function TxOutcome({ outcome, done }: { outcome: Outcome | null; done: string }) {
  if (!outcome) return null
  if (!outcome.ok) return <Notice tone="error">{outcome.error}</Notice>
  return (
    <View style={{ gap: 4 }}>
      <Notice tone="success">{done}</Notice>
      <Link title="View on Solana Explorer" url={explorerTx(outcome.signature)} />
    </View>
  )
}

/** Button that has the web app build the transaction at `path`, the wallet sign it, and shows the outcome. */
export function TxButton({
  title,
  path,
  done,
  onSuccess,
}: {
  title: string
  path: string
  done: string
  /** For a parent that unmounts this button once the refetch lands (a claimed receipt). */
  onSuccess?: (signature: string) => void
}) {
  const { busy, outcome, run } = useTx(onSuccess)
  return (
    <View style={{ gap: 12 }}>
      <Button title={busy ? 'Waiting for wallet…' : title} onPress={() => void run(path)} disabled={busy} />
      <TxOutcome outcome={outcome} done={done} />
    </View>
  )
}
