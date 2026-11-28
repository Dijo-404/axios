# Axios for Seeker (Android)

The buyer side of Axios as a native Android app: buy CAMKIT-01 with a price-drop guarantee, scan a Solana Pay code to buy, see your receipts, and claim the rebate when the price drops. Your phone wallet signs every transaction through **Mobile Wallet Adapter**. It runs on **Solana devnet**.

It was scaffolded from the official Solana Mobile template `expo-web3js-minimal` (Expo + React Native + web3.js, with MWA already wired up):

```bash
npx solana-mobile@latest create mobile --template gh:solana-mobile/templates/mobile/expo-web3js-minimal --pm npm
```

The app builds no transactions itself. The deployed web app builds them on the same server routes the website, the Blink and the Solana Pay QR use. The app then has the wallet sign and send them:

| Action | Server route                                                           | Signed with                   |
| ------ | ---------------------------------------------------------------------- | ----------------------------- |
| Buy    | `POST /api/pay/<product>` `{account}` (Solana Pay transaction request) | MWA `signAndSendTransactions` |
| Claim  | `POST /api/actions/claim/<receipt>` `{account}` (Solana Action)        | MWA `signAndSendTransactions` |

Before the wallet opens, the app checks the returned transaction: the fee payer must be your wallet, and every instruction must call the Axios program ([`lib/api.ts`](lib/api.ts)).

## Features

- **Connect** with Mobile Wallet Adapter (chain `solana:devnet`). Tap the wallet chip at the top right to connect or disconnect.
- **Shop** ([`app/index.tsx`](app/index.tsx)) reads the CAMKIT-01 Product account from devnet: its price, its rebate cap and its protection window. A coral card shows the guarantee (for example "Up to 4.00 tUSDC back"). **Buy** signs and sends the purchase and then links to Solana Explorer.
- **Scan to pay** ([`app/scan.tsx`](app/scan.tsx)) uses the camera to read the Solana Pay QR on the web shop, `solana:https://<host>/api/pay/<product>`, and opens that product with the same Buy flow. Any other code is rejected: a transfer request, another scheme, another host or another path ([`lib/solana-pay.ts`](lib/solana-pay.ts)).
- **My receipts** ([`app/receipts.tsx`](app/receipts.tsx)) lists your Receipt accounts (`getProgramAccounts` with a memcmp on the buyer field). Each one shows its status, what you paid, the rebate reserved for it, what has been paid out, and what you can claim right now. **Claim** signs and sends the claim.
- **Price-drop alert** ([`features/claim-alerts.tsx`](features/claim-alerts.tsx)): while the app is open, it checks your receipts every 25 seconds, and again each time the app comes back to the front. When a receipt becomes claimable, the phone shows a local notification: "Price dropped. You're owed 4.00 tUSDC. Tap to claim." Tapping it opens My receipts. Each change alerts once. There is no background polling and no push server.

The "claimable now" math is a port of the web's eligibility helpers ([`lib/rebate.ts`](lib/rebate.ts), mirroring `web/lib/rebate.ts` and the program's `math.rs`). Accounts are decoded with a small borsh reader ([`lib/accounts.ts`](lib/accounts.ts)). Its tests recompute every field offset and discriminator from `web/lib/idl/axios.json`.

## Phone features it uses

| Feature                    | Library                                                  | Android permission                                          |
| -------------------------- | -------------------------------------------------------- | ----------------------------------------------------------- |
| Wallet connect and signing | Mobile Wallet Adapter (`@wallet-ui/react-native-web3js`) | none                                                        |
| Camera QR scanning         | `expo-camera` (barcode scanner, QR only)                 | `CAMERA` (asked when you open Scan to pay; no microphone)   |
| Local notifications        | `expo-notifications`                                     | `POST_NOTIFICATIONS` (asked at first launch on Android 13+) |

## Devnet setup

1. Install a wallet that supports Mobile Wallet Adapter and switch it to devnet:
   - **Phantom**: Settings → Developer Settings → Testnet Mode → Solana Devnet.
   - **Solflare**: Settings → Network → Devnet.
   - **Emulator**: the Solana Mobile **Fake Wallet** (`android/fakewallet` in [solana-mobile/mobile-wallet-adapter](https://github.com/solana-mobile/mobile-wallet-adapter)). Build it and install it on the same emulator.
2. Give the wallet devnet SOL for fees, from [faucet.solana.com](https://faucet.solana.com).
3. Give the wallet some tUSDC, the 6-decimal devnet test token (mint `8BQZGGg9xiP1kXkTjbGDACLwGm4cQcQB83GN9N5ueZyX`). It has no public faucet. A purchase pays from the wallet's tUSDC token account, so that account must exist first. The project owner, who holds the mint authority, runs:

   ```bash
   spl-token create-account 8BQZGGg9xiP1kXkTjbGDACLwGm4cQcQB83GN9N5ueZyX --owner <wallet> --url devnet
   spl-token mint 8BQZGGg9xiP1kXkTjbGDACLwGm4cQcQB83GN9N5ueZyX 40 --recipient-owner <wallet> --url devnet
   ```

The app reads devnet through `https://api.devnet.solana.com` and calls the deployed web app at `https://axios-xi-seven.vercel.app`. To point it somewhere else, set these before you build:

| Variable                    | Default                                                    |
| --------------------------- | ---------------------------------------------------------- |
| `EXPO_PUBLIC_AXIOS_API_URL` | `https://axios-xi-seven.vercel.app`                        |
| `EXPO_PUBLIC_RPC_URL`       | devnet `clusterApiUrl`                                     |
| `EXPO_PUBLIC_PRODUCT`       | `EPoNP1uz6uzpg6E4RWQmahrmyLetqe9M94VDNmivenHz` (CAMKIT-01) |

## Install the APK (judges)

1. Download `axios-seeker.apk` from the repository's GitHub release.
2. On the phone, open the file and allow installs from that source. With a cable or an emulator, run `adb install axios-seeker.apk` instead.
3. Open **Axios**, tap **Connect**, approve in your devnet wallet, then **Buy for 20.00 tUSDC** and approve again.

The release APK contains its JavaScript bundle, so it runs without Metro. It is signed with the app's own release key, whose fingerprint is the only one in [`assetlinks.json`](https://axios-xi-seven.vercel.app/.well-known/assetlinks.json), so wallets can verify the app. You can sideload it, but it is not a Play Store build.

## Develop

You need Node 20+, JDK 17 and the Android SDK (platform 37, build-tools 37.0.0, NDK 27.1.12297006). Set `JAVA_HOME` and `ANDROID_HOME`.

```bash
cd mobile
npm install
npm run android        # expo run:android: builds the dev client, installs it, starts Metro
npm run dev            # Metro only, once the dev client is installed
npm test               # jest: account decoding, rebate math, Solana Pay parsing, alert diff, server-tx checks
npm run typecheck
npm run lint:check
```

`mobile/` is a separate npm project. It is not part of the root pnpm workspace.

## Build the release APK

These steps sign with Expo's debug keystore. The published APK is re-signed with the app's private release key (not in the repo), so only it matches `assetlinks.json`; a locally built APK installs and runs, but wallets show it as unverified.

```bash
cd mobile
npx expo prebuild --platform android
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64
# -> android/app/build/outputs/apk/release/app-release.apk
```

`arm64-v8a` covers Seeker and other phones, and `x86_64` covers emulators. Leave out `-PreactNativeArchitectures` to build all four ABIs. `android/`, `ios/` and `*.apk` are generated and git-ignored.
