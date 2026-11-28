import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs'
import { StatusBar } from 'expo-status-bar'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { color, radius } from '@/constants/theme'
import { ClaimAlerts } from '@/features/claim-alerts'

const TITLES: Record<string, string> = { index: 'Shop', scan: 'Scan to pay', receipts: 'My receipts' }

export default function RootLayout() {
  return (
    <AppProviders>
      <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <PillBar {...props} />}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="scan" />
        <Tabs.Screen name="receipts" />
      </Tabs>
      <ClaimAlerts />
      <StatusBar style="dark" />
    </AppProviders>
  )
}

/** The web app's pill nav, at the bottom where a thumb reaches it: the active tab is an ink pill. */
function PillBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  return (
    <View style={[styles.wrap, { paddingBottom: insets.bottom + 12 }]} pointerEvents="box-none">
      <View style={styles.bar} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          const active = state.index === i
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
