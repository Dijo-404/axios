import { PublicKey } from '@solana/web3.js'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useLocalSearchParams } from 'expo-router'
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native'
import { TxButton } from '@/components/tx-button'
import { Button, Card, Field, H1, Link, Muted, Notice, Screen } from '@/components/ui'
import { AppConfig } from '@/constants/app-config'
import { color, font, radius } from '@/constants/theme'
import { useProduct } from '@/features/axios'
import { explorerAddress, formatDuration, formatTusdc } from '@/lib/format'
import { maxRebate } from '@/lib/rebate'
import { formatError } from '@/utils/format-error'

function productFrom(param: string | undefined): PublicKey {
  try {
    return param ? new PublicKey(param) : AppConfig.product
  } catch {
    return AppConfig.product
  }
}

export default function ProductScreen() {
  // Scan to pay lands here with ?product=<address>; otherwise the demo product.
  const key = productFrom(useLocalSearchParams<{ product?: string }>().product)
  const { account, connect } = useMobileWallet()
  const { data: product, error, isPending, refetch, isRefetching } = useProduct(key)

  return (
    <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
      {isPending ? (
        <ActivityIndicator color={color.ink} style={{ marginTop: 48 }} accessibilityLabel="Loading product" />
      ) : error || !product ? (
        <Notice tone="error">
          {error
            ? `Could not read the product from devnet: ${formatError(error)}`
            : 'No Axios product at this address.'}
        </Notice>
      ) : (
        <>
          <View style={{ gap: 6 }}>
            <H1>{product.sku}</H1>
            <Text style={styles.price} accessibilityLabel={`Price ${formatTusdc(product.price)} tUSDC`}>
              {formatTusdc(product.price)}
              <Text style={styles.priceUnit}> tUSDC</Text>
            </Text>
          </View>

          <View style={styles.guarantee}>
            <Text style={styles.guaranteeKicker}>Price-drop guarantee</Text>
            <Text style={styles.guaranteeBig}>
              Up to {formatTusdc(maxRebate(product.price, product.capBps))} tUSDC back
            </Text>
            <Text style={styles.guaranteeBody}>
              If the price drops within {formatDuration(product.windowSecs)} of your purchase, you claim the difference.
              The rebate is reserved on-chain the moment you pay.
            </Text>
          </View>

          <Card>
            <View style={styles.fields}>
              <Field label="Rebate cap" value={`${product.capBps / 100}%`} />
              <Field label="Window" value={formatDuration(product.windowSecs)} />
            </View>
            <Link title="Product on Solana Explorer" url={explorerAddress(key.toBase58())} />
          </Card>

          {!product.active ? (
            <Notice tone="error">This product is not on sale right now.</Notice>
          ) : account ? (
            <TxButton
              title={`Buy for ${formatTusdc(product.price)} tUSDC`}
              path={`/api/pay/${key.toBase58()}`}
              done="Bought. Your rebate is reserved; it shows under My receipts."
            />
          ) : (
            <View style={{ gap: 10 }}>
              <Button
                title="Connect wallet to buy"
                onPress={() => connect().catch((e) => Alert.alert('Wallet not connected', formatError(e)))}
              />
              <Muted>Uses Mobile Wallet Adapter on devnet. Your wallet signs; Axios never holds your keys.</Muted>
            </View>
          )}
        </>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  price: { ...font.hero, fontSize: 56, color: color.ink },
  priceUnit: { fontSize: 18, color: color.muted, letterSpacing: 0 },
  guarantee: { backgroundColor: color.coralOxide, borderRadius: radius.feature, padding: 28, gap: 12 },
  guaranteeKicker: { color: color.onDarkMuted, fontSize: 14 },
  guaranteeBig: {
    color: color.onDark,
    fontSize: 32,
    lineHeight: 36,
    fontWeight: '500',
    letterSpacing: -1.2,
    fontVariant: ['tabular-nums'],
  },
  guaranteeBody: { color: color.onDark, fontSize: 15, lineHeight: 22 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
})
