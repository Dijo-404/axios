import { router } from 'expo-router'
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react'
import { loadRole, saveRole, type Role } from '@/lib/role'

/** Where each role lands. */
export const HOME = { buyer: '/', merchant: '/dashboard' } as const

type RoleState = {
  loaded: boolean
  role: Role | null
  picking: boolean
  choose: (role: Role) => void
  /** Reopen the picker (the header role chip). */
  change: () => void
  close: () => void
}

const RoleContext = createContext<RoleState | null>(null)

export function useRole(): RoleState {
  const ctx = useContext(RoleContext)
  if (!ctx) throw new Error('useRole outside RoleProvider')
  return ctx
}

export function RoleProvider({ children }: PropsWithChildren) {
  const [{ loaded, role }, setState] = useState<{ loaded: boolean; role: Role | null }>({ loaded: false, role: null })
  const [picking, setPicking] = useState(false)

  useEffect(() => {
    void loadRole().then((saved) => setState({ loaded: true, role: saved }))
  }, [])

  const value: RoleState = {
    loaded,
    role,
    picking,
    choose: (next) => {
      setState({ loaded: true, role: next })
      setPicking(false)
      // A failed write only means the picker shows again on the next launch.
      saveRole(next).catch(() => {})
      if (next !== role) router.navigate(HOME[next])
    },
    change: () => setPicking(true),
    close: () => setPicking(false),
  }
  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>
}
