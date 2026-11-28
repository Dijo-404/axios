import { useState } from 'react'
import { View } from 'react-native'
import { useServerTx } from '@/features/axios'
import { explorerTx } from '@/lib/format'
import { formatError } from '@/utils/format-error'
import { Button, Link, Notice } from './ui'

type Outcome = { ok: true; signature: string; message: string } | { ok: false; error: string }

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
  const send = useServerTx()
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  async function run() {
    setBusy(true)
    setOutcome(null)
    try {
      const result = await send(path)
      setOutcome({ ok: true, ...result })
      onSuccess?.(result.signature)
    } catch (e) {
      setOutcome({ ok: false, error: formatError(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <Button title={busy ? 'Waiting for wallet…' : title} onPress={() => void run()} disabled={busy} />
      {outcome?.ok === false ? <Notice tone="error">{outcome.error}</Notice> : null}
      {outcome?.ok ? (
        <View style={{ gap: 4 }}>
          <Notice tone="success">{done}</Notice>
          <Link title="View on Solana Explorer" url={explorerTx(outcome.signature)} />
        </View>
      ) : null}
    </View>
  )
}
