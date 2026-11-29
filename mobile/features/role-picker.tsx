import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { router, useRootNavigationState } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Alert, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ReadOnlyNote } from '@/components/merchant'
import { Button, H1, Muted } from '@/components/ui'
import { color, font, radius } from '@/constants/theme'
import { shortKey } from '@/lib/format'
import { detectRole, type Role } from '@/lib/role'
import { formatError } from '@/utils/format-error'
import { useMerchant } from './axios'
import { HOME, useRole } from './role'
import { accountKey } from '@/lib/wallet'

const ROLES: { role: Role; title: string; body: string }[] = [
  {
    role: 'buyer',
    title: "I'm buying",
    body: 'Shop with a price-drop guarantee: buy, track receipts, claim the difference.',
  },
  {
    role: 'merchant',
    title: "I'm the merchant",
    body: 'Watch the rebate vault, set the price, run Market Watch and approve its proposals.',
  },
]

/**
 * Full-screen "Choose your role" over the tabs: on first launch, and when the header role chip reopens it. Also sends a
 * saved merchant to the dashboard on launch. Covers the tabs with cream until the saved role is read.
 */
export function RoleGate() {
  const { loaded, role, picking, choose, close } = useRole()
  const navReady = !!useRootNavigationState()?.key
  const routed = useRef(false)

  useEffect(() => {
    if (!navReady || !loaded || routed.current) return
    routed.current = true
    if (role === 'merchant') router.navigate(HOME.merchant)
  }, [navReady, loaded, role])

  if (!loaded) return <View style={[StyleSheet.absoluteFill, { backgroundColor: color.cream }]} />
  if (role && !picking) return null
  return <RolePicker current={role} onChoose={choose} onClose={role ? close : undefined} />
}

function RolePicker({
  current,
  onChoose,
  onClose,
}: {
  current: Role | null
  onChoose: (role: Role) => void
  onClose?: () => void
}) {
  const { account, connect } = useMobileWallet()
  const merchant = useMerchant()
  const wallet = accountKey(account)?.toBase58() ?? null
  const authority = merchant.data?.merchant.authority.toBase58() ?? null
  const detected = detectRole(wallet, authority)
  const [choice, setChoice] = useState<Role | null>(null)
  const selected = choice ?? current ?? detected ?? 'buyer'
  const readOnly = selected === 'merchant' && detected === 'buyer'

  useEffect(() => {
    if (!onClose) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose()
      return true
    })
    return () => sub.remove()
  }, [onClose])

  return (
    <SafeAreaView style={[StyleSheet.absoluteFill, styles.screen]} edges={['top', 'left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.brand} accessible accessibilityRole="header" accessibilityLabel="Axios">
          <View style={styles.dot} />
          <Text style={styles.brandText}>axios</Text>
        </View>

        <View style={{ gap: 8 }}>
          <H1>Choose your role</H1>
          <Muted>Buy as a shopper or run the store. Your wallet still decides what you can sign.</Muted>
        </View>

        <View accessibilityRole="radiogroup" accessibilityLabel="Role" style={{ gap: 12 }}>
          {ROLES.map((r) => {
            const on = r.role === selected
            const mine = r.role === detected
            return (
              <Pressable
                key={r.role}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${r.title}${mine ? ', this wallet' : ''}. ${r.body}`}
                onPress={() => setChoice(r.role)}
                android_ripple={{ color: on ? 'rgba(255,255,255,0.12)' : 'rgba(10,10,10,0.06)' }}
                style={[styles.option, on ? styles.optionOn : styles.optionOff]}
              >
                <View style={[styles.radio, { borderColor: on ? color.coral : 'rgba(10,10,10,0.4)' }]}>
                  {on ? <View style={styles.radioDot} /> : null}
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.titleRow}>
                    <Text style={[styles.optionTitle, { color: on ? color.onDark : color.ink }]}>{r.title}</Text>
                    {mine ? (
                      <View style={styles.tag}>
                        <Text style={styles.tagText}>This wallet</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[styles.optionBody, { color: on ? color.onDarkMuted : color.muted }]}>{r.body}</Text>
                </View>
              </Pressable>
            )
          })}
        </View>

        {readOnly ? <ReadOnlyNote authority={authority} /> : null}

        {wallet ? (
          <View style={styles.connected}>
            <View style={styles.connectedDot} />
            <Muted>
              Connected as <Text style={{ fontFamily: font.mono, color: color.ink }}>{shortKey(wallet)}</Text>
            </Muted>
          </View>
        ) : (
          <Button
            title="Connect wallet to check its role"
            variant="secondary"
            onPress={() => connect().catch((e) => Alert.alert('Wallet not connected', formatError(e)))}
          />
        )}

        <Button
          title={selected === 'merchant' ? 'Continue to the dashboard' : 'Continue to the shop'}
          onPress={() => onChoose(selected)}
        />
        {onClose ? <Button title="Cancel" variant="secondary" onPress={onClose} /> : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { backgroundColor: color.cream },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 20 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.coral },
  brandText: { fontSize: 22, fontWeight: '500', letterSpacing: -0.8, color: color.ink },
  option: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    padding: 18,
    borderRadius: radius.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  optionOn: { backgroundColor: color.ink, borderColor: color.ink },
  optionOff: { backgroundColor: color.card, borderColor: color.hairlineStrong },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    marginTop: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.coral },
  titleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  optionTitle: { fontSize: 19, fontWeight: '500', letterSpacing: -0.4 },
  optionBody: { fontSize: 15, lineHeight: 21 },
  tag: { backgroundColor: color.mintTint, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  tagText: { fontSize: 12, fontWeight: '500', color: color.ink },
  connected: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  connectedDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.positive },
})
