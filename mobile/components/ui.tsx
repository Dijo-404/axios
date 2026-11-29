import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import type { PropsWithChildren, ReactNode } from 'react'
import {
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { color, font, radius } from '@/constants/theme'
import { useRole } from '@/features/role'
import { useSeeker } from '@/features/seeker'
import { formatTusdc, shortKey } from '@/lib/format'
import type { SeekerStatus } from '@/lib/seeker'
import { formatError } from '@/utils/format-error'
import { accountKey } from '@/lib/wallet'

/** Cream page with the brand row on top; `onRefresh` turns on pull-to-refresh. */
export function Screen({
  children,
  onRefresh,
  refreshing = false,
}: PropsWithChildren<{ onRefresh?: () => void; refreshing?: boolean }>) {
  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={s.content}
        refreshControl={
          onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={color.ink} /> : undefined
        }
      >
        <TopBar />
        {children}
      </ScrollView>
    </SafeAreaView>
  )
}

function TopBar() {
  return (
    <View style={{ gap: 8 }}>
      <View style={s.topBar}>
        <View style={s.brand} accessible accessibilityRole="header" accessibilityLabel="Axios">
          <View style={s.dot} />
          <Text style={s.brandText} numberOfLines={1}>
            axios
          </Text>
        </View>
        <RoleChip />
        <View style={s.devnet}>
          <Text style={s.devnetText}>DEVNET</Text>
        </View>
        <WalletChip />
      </View>
      <SeekerBadges />
    </View>
  )
}

// SKR has 6 decimals like tUSDC; under 0.01 would read "0.00", so it is not shown.
const showSkr = (skr: bigint) => skr >= 10_000n

/** Under the wallet chip: "Seeker owner" and the SKR balance, from a read-only mainnet check. Nothing otherwise. */
function SeekerBadges() {
  const { data } = useSeeker()
  if (!data || (!data.sgt.length && !showSkr(data.skr))) return null
  return (
    <View style={s.seekerRow}>
      {data.sgt.length ? (
        <View
          style={[s.chip, { backgroundColor: color.mintTint }]}
          accessible
          accessibilityLabel="Seeker owner: this wallet holds a Seeker Genesis Token"
        >
          <View style={[s.chipDot, { backgroundColor: color.coral }]} />
          <Text style={s.chipText}>Seeker owner</Text>
        </View>
      ) : null}
      {showSkr(data.skr) ? (
        <View style={[s.chip, { backgroundColor: color.surfaceCard }]}>
          <Text style={[s.chipText, { fontFamily: font.mono }]}>{formatTusdc(data.skr)} SKR</Text>
        </View>
      ) : null}
    </View>
  )
}

/** The wallet sheet's Seeker line; null while the check runs or after it failed. */
function seekerLine(status: SeekerStatus | undefined): string | null {
  if (!status) return null
  const owner = status.sgt.length ? `Seeker owner, Genesis Token #${status.sgt.join(', #')}` : 'Not a Seeker'
  return showSkr(status.skr) ? `${owner}\n${formatTusdc(status.skr)} SKR` : owner
}

/** Header control for the role picked at first launch: reopens the picker. */
function RoleChip() {
  const { role, change } = useRole()
  if (!role) return null
  const label = role === 'merchant' ? 'Merchant' : 'Buyer'
  return (
    <Pressable
      onPress={change}
      accessibilityRole="button"
      accessibilityLabel={`Role: ${label}. Change role`}
      android_ripple={{ color: 'rgba(10,10,10,0.08)' }}
      style={s.roleChip}
    >
      <Text style={s.roleText}>{label} ▾</Text>
    </Pressable>
  )
}

function WalletChip() {
  const { account, connect, disconnect } = useMobileWallet()
  const seeker = useSeeker().data
  const onPress = () => {
    if (!account) {
      connect().catch((e) => Alert.alert('Wallet not connected', formatError(e)))
      return
    }
    Alert.alert('Wallet', [accountKey(account)?.toBase58(), seekerLine(seeker)].filter(Boolean).join('\n\n'), [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Disconnect', style: 'destructive', onPress: () => void disconnect() },
    ])
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={account ? `Wallet ${accountKey(account)?.toBase58() ?? ''}, tap to disconnect` : 'Connect wallet'}
      android_ripple={{ color: 'rgba(255,255,255,0.2)', borderless: false }}
      style={s.walletChip}
    >
      <Text style={[s.walletText, account && { fontFamily: font.mono }]}>
        {account ? shortKey(accountKey(account) ?? account.address) : 'Connect'}
      </Text>
    </Pressable>
  )
}

export function Button({
  title,
  onPress,
  disabled,
  variant = 'primary',
}: {
  title: string
  onPress: () => void
  disabled?: boolean
  variant?: 'primary' | 'secondary'
}) {
  const primary = variant === 'primary'
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      android_ripple={{ color: primary ? 'rgba(255,255,255,0.18)' : 'rgba(10,10,10,0.08)' }}
      style={({ pressed }) => [
        s.button,
        primary ? s.buttonPrimary : s.buttonSecondary,
        disabled && { opacity: 0.45 },
        pressed && { opacity: 0.85 },
      ]}
    >
      <Text style={[s.buttonText, { color: primary ? color.onDark : color.ink }]}>{title}</Text>
    </Pressable>
  )
}

export function Card({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  return <View style={[s.card, style]}>{children}</View>
}

export function H1({ children }: { children: ReactNode }) {
  return (
    <Text style={s.h1} accessibilityRole="header">
      {children}
    </Text>
  )
}

export function Muted({ children, style }: PropsWithChildren<{ style?: object }>) {
  return <Text style={[s.muted, style]}>{children}</Text>
}

/** A labelled number: muted label, mono value. */
export function Field({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View style={s.field} accessible accessibilityLabel={`${label} ${value}${unit ? ` ${unit}` : ''}`}>
      <Text style={s.fieldLabel}>{label}</Text>
      <Text style={s.fieldValue}>
        {value}
        {unit ? <Text style={s.fieldUnit}> {unit}</Text> : null}
      </Text>
    </View>
  )
}

const CHIP = {
  open: { label: 'Protected', bg: color.coralTint },
  settled: { label: 'Settled', bg: color.surfaceCard },
  expired: { label: 'Expired', bg: color.surfaceCard },
  claimable: { label: 'Claimable', bg: color.mintTint },
} as const

export function StatusChip({ status }: { status: keyof typeof CHIP }) {
  const c = CHIP[status]
  return (
    <View style={[s.chip, { backgroundColor: c.bg }]}>
      <View style={[s.chipDot, { backgroundColor: status === 'claimable' ? color.positive : color.ink }]} />
      <Text style={s.chipText}>{c.label}</Text>
    </View>
  )
}

/** `tint` for a link on a signature card, where coral-oxide text would fall below AA. */
export function Link({ title, url, tint }: { title: string; url: string; tint?: string }) {
  return (
    <Pressable onPress={() => void Linking.openURL(url)} accessibilityRole="link" hitSlop={12} style={s.link}>
      <Text style={[s.linkText, tint ? { color: tint } : null]}>{title} ↗</Text>
    </Pressable>
  )
}

/** Outcome line under an action. */
export function Notice({ tone, children }: PropsWithChildren<{ tone: 'error' | 'success' }>) {
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[s.notice, { backgroundColor: tone === 'error' ? color.coralTint : color.mintTint }]}
    >
      <Text style={s.noticeText}>{children}</Text>
    </View>
  )
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.cream },
  content: { paddingHorizontal: 20, paddingBottom: 120, gap: 20 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 8, paddingBottom: 4 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: 'auto', flexShrink: 1 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.coral },
  brandText: { fontSize: 22, fontWeight: '500', letterSpacing: -0.8, color: color.ink },
  devnet: { backgroundColor: color.ochreTint, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  devnetText: { fontFamily: font.mono, fontSize: 11, letterSpacing: 0.9, color: color.ink },
  walletChip: {
    minHeight: 40,
    minWidth: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: color.ink,
    overflow: 'hidden',
  },
  walletText: { color: color.onDark, fontSize: 14, fontWeight: '500' },
  roleChip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.hairlineStrong,
    backgroundColor: color.card,
    overflow: 'hidden',
  },
  roleText: { color: color.ink, fontSize: 14, fontWeight: '500' },
  seekerRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 6 },
  input: {
    minHeight: 52,
    flex: 1,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: color.hairlineStrong,
    backgroundColor: color.card,
    paddingHorizontal: 16,
    fontFamily: font.mono,
    fontSize: 18,
    color: color.ink,
  },
  button: {
    minHeight: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    overflow: 'hidden',
  },
  buttonPrimary: { backgroundColor: color.ink },
  buttonSecondary: { backgroundColor: color.card, borderWidth: 1, borderColor: color.hairlineStrong },
  buttonText: { fontSize: 16, fontWeight: '500' },
  card: {
    backgroundColor: color.card,
    borderColor: color.hairline,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 20,
    gap: 16,
  },
  h1: { fontSize: 40, lineHeight: 44, fontWeight: '500', letterSpacing: -1.6, color: color.ink, marginTop: 12 },
  muted: { fontSize: 15, lineHeight: 22, color: color.muted },
  field: { flexBasis: '45%', flexGrow: 1, gap: 4 },
  fieldLabel: { fontSize: 13, color: color.muted },
  fieldValue: { fontFamily: font.mono, fontSize: 18, color: color.ink },
  fieldUnit: { fontSize: 13, color: color.muted },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipText: { fontSize: 13, color: color.ink, fontWeight: '500' },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontSize: 15, color: color.coralOxide, textDecorationLine: 'underline' },
  notice: { borderRadius: radius.input, padding: 14 },
  noticeText: { fontSize: 15, lineHeight: 21, color: color.ink },
})
