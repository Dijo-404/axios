import { router, usePathname } from 'expo-router'
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { color, radius } from '@/constants/theme'
import { ClaimAlerts } from '@/features/claim-alerts'
import { HOME, useRole } from '@/features/role'
import { RoleGate } from '@/features/role-picker'
import type { Role } from '@/lib/role'

const TITLES: Record<string, string> = {
  index: 'Shop',
  scan: 'Scan to pay',
  receipts: 'My receipts',
  dashboard: 'Dashboard',
  sales: 'Receipts',
  agent: 'Agent',
}
/** Each role's tabs in the bar; the other role's screens stay reachable by link (a claim alert opens My receipts). */
const TABS: Record<Role, string[]> = { buyer: ['index', 'scan', 'receipts'], merchant: ['dashboard', 'sales', 'agent'] }

export default function RootLayout() {
  return (
    <AppProviders>
      <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <PillBar {...props} />}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="scan" />
        <Tabs.Screen name="receipts" />
        <Tabs.Screen name="dashboard" />
        <Tabs.Screen name="sales" />
        <Tabs.Screen name="agent" />
      </Tabs>
      <ClaimAlerts />
      <MerchantBack />
      <RoleGate />
      <StatusBar style="dark" />
    </AppProviders>
  )
}

/**
 * Tabs' back goes to the first route, the buyer Shop. In merchant mode back goes to Dashboard, and from there leaves
 * the app. The role loads async, so this registers after the navigation container's listener and BackHandler runs it
 * first; the role picker registers later still and keeps its own back.
 */
function MerchantBack() {
  const { role, picking } = useRole()
  const pathname = usePathname()
  useEffect(() => {
    if (role !== 'merchant' || picking) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pathname === HOME.merchant) BackHandler.exitApp()
      else router.navigate(HOME.merchant)
      return true
    })
    return () => sub.remove()
  }, [role, picking, pathname])
  return null
}

/** The web app's pill nav, at the bottom where a thumb reaches it: the active tab is an ink pill. */
function PillBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const tabs = TABS[useRole().role ?? 'buyer']
  const activeKey = state.routes[state.index]?.key
  return (
    <View style={[styles.wrap, { paddingBottom: insets.bottom + 12 }]} pointerEvents="box-none">
      <View style={styles.bar} accessibilityRole="tablist">
        {state.routes
          .filter((route) => tabs.includes(route.name))
          .map((route) => {
            const active = route.key === activeKey
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => !active && navigateToTab(route.key)}
                style={[styles.tab, active && styles.tabActive]}
              >
                <Text style={[styles.label, active && styles.labelActive]}>{TITLES[route.name] ?? route.name}</Text>
              </Pressable>
            )
          })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  bar: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,250,240,0.96)',
    borderWidth: 1,
    borderColor: color.hairlineStrong,
  },
  tab: { minHeight: 48, paddingHorizontal: 18, borderRadius: radius.pill, justifyContent: 'center' },
  tabActive: { backgroundColor: color.ink },
  label: { fontSize: 15, fontWeight: '500', color: color.body },
  labelActive: { color: color.onDark },
})
