import AsyncStorage from '@react-native-async-storage/async-storage'
import { detectRole, loadRole, saveRole } from './role'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

const AUTHORITY = '7FhA6hkSfTiXTmpekwH3cSx2ya9mJjiuPCsgwDxrat9R'
const MERCHANT_PDA = '7wcJsgJrL5MaAmWHf9nTErg3gWwvhsUBU2eF43Km4RMo'

beforeEach(() => AsyncStorage.clear())

test('first launch has no role; a saved role comes back on the next launch', async () => {
  expect(await loadRole()).toBeNull()
  await saveRole('merchant')
  expect(await loadRole()).toBe('merchant')
  await saveRole('buyer')
  expect(await loadRole()).toBe('buyer')
})

test('an unknown or unreadable stored value shows the picker again', async () => {
  await AsyncStorage.setItem('axios.role', 'admin')
  expect(await loadRole()).toBeNull()
  jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'))
  expect(await loadRole()).toBeNull()
})

test('the merchant authority is the merchant, any other wallet a buyer, unknown while loading', () => {
  expect(detectRole(AUTHORITY, AUTHORITY)).toBe('merchant')
  expect(detectRole('BuyerWa11et1111111111111111111111111111111', AUTHORITY)).toBe('buyer')
  // The Merchant PDA is not a wallet (D7).
  expect(detectRole(MERCHANT_PDA, AUTHORITY)).toBe('buyer')
  expect(detectRole(null, AUTHORITY)).toBeNull()
  expect(detectRole(AUTHORITY, null)).toBeNull()
})
