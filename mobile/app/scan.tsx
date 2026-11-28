import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera'
import { router, useIsFocused } from 'expo-router'
import { useRef, useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { Button, H1, Muted, Notice, Screen } from '@/components/ui'
import { AppConfig } from '@/constants/app-config'
import { color, radius } from '@/constants/theme'
import { parsePayLink } from '@/lib/solana-pay'

export default function ScanScreen() {
  const focused = useIsFocused()
  const [permission, requestPermission] = useCameraPermissions()
  const [error, setError] = useState<string | null>(null)
  // The camera reports the same code many times a second: act on the first, ignore repeats.
  const last = useRef<string | null>(null)

  function onScanned({ data }: BarcodeScanningResult) {
    if (data === last.current) return
    last.current = data
    const link = parsePayLink(data, AppConfig.apiBase)
    if (!link.ok) {
      setError(link.error)
      return
    }
    setError(null)
    router.navigate({ pathname: '/', params: { product: link.product } })
    // Let the same code be scanned again after coming back.
    setTimeout(() => (last.current = null), 1500)
  }

  return (
    <Screen>
      <View style={{ gap: 8 }}>
        <H1>Scan to pay</H1>
        <Muted>
          Point the camera at the Solana Pay code in the Axios shop. You confirm the purchase on the next screen.
        </Muted>
      </View>

      {!permission ? null : permission.granted ? (
        <View style={styles.frame}>
          {/* Mounted only while this tab is in front, so the camera is released elsewhere. */}
          {focused ? (
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={onScanned}
              accessibilityLabel="Camera viewfinder for Solana Pay codes"
            />
          ) : null}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Muted>Axios needs the camera to read the code. Nothing is recorded or uploaded.</Muted>
          {permission.canAskAgain ? (
            <Button title="Allow camera" onPress={() => void requestPermission()} />
          ) : (
            <Button title="Open settings" onPress={() => void Linking.openSettings()} />
          )}
        </View>
      )}

      {error ? <Notice tone="error">{error}</Notice> : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  frame: {
    aspectRatio: 1,
    borderRadius: radius.feature,
    overflow: 'hidden',
    backgroundColor: color.ink,
    borderWidth: 1,
    borderColor: color.hairlineStrong,
  },
})
