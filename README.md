# Axios v2

A price-drop guarantee enforced by a Solana program (Dev3pack Global Hackathon, devnet). Spec: [docs/AXIOS_V2.md](docs/AXIOS_V2.md). Work tracker: issue #1.

<!-- section:cutoff -->
_TODO_
<!-- /section:cutoff -->

<!-- section:story -->
_TODO_
<!-- /section:story -->

<!-- section:addresses -->
_TODO_
<!-- /section:addresses -->

<!-- section:whats-real -->
_TODO_
<!-- /section:whats-real -->

<!-- section:trust -->
_TODO_
<!-- /section:trust -->

<!-- section:agents -->
_TODO_
<!-- /section:agents -->

<!-- section:tests -->
_TODO_
<!-- /section:tests -->

<!-- section:dev -->
_TODO_
<!-- /section:dev -->

<!-- section:versions -->
## Toolchain (pinned; do not upgrade)

| Tool | Version | Pinned in |
| --- | --- | --- |
| Anchor CLI | 1.2.2 (`avm install 1.2.2 --from-source`) | `Anchor.toml [toolchain] anchor_version` |
| Solana CLI (Agave) | 4.1.2 | `Anchor.toml [toolchain] solana_version` |
| platform-tools | v1.57 | resolved by Anchor 1.2.2 |
| Rust (workspace MSRV) | 1.89.0 | `rust-toolchain.toml` |
| Node.js | 26.x (built with v26.13.1) | `package.json engines` |
| pnpm | 12.23.0 | `package.json packageManager` |
| `@anchor-lang/core` (Anchor TS client; replaces `@coral-xyz/anchor` in Anchor 1.x) | 1.2.2 | root + `web/package.json` |
| `@solana/web3.js` | 1.99.0 | root + `web/package.json` |
| `litesvm` (Rust crate, program tests) | 0.15.0 | `programs/axios/Cargo.toml` |
| Next.js | 16.4.6 | `web/package.json` |

Program id (localnet + devnet): `9kNqDvStLdsQFWhFXwky84U4Dz53ongKeXzB9P8jDeWT`. Never run `anchor keys sync`.
<!-- /section:versions -->

<!-- section:credits -->
_TODO_
<!-- /section:credits -->
