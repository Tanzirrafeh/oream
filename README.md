# Oream — Multi-Currency USDC-Backed Stablecoin Platform

> Built with [Arc Studio](https://studio.arc.io)

Oream (formerly xReserve) is a decentralized platform on Arc Testnet that lets anyone deposit USDC and instantly mint a stablecoin pegged to their local currency — bdtX for Bangladeshi Taka, eurX for Euro, ngnX for Nigerian Naira, and 22 more. Every token is fully backed 1:1 by real USDC held in an on-chain reserve pool. No custodian, no trust, no paperwork. Just deposit USDC, get your local stablecoin, and redeem it back at any time.

---

## Table of Contents

1. [Why This Project](#1-why-this-project)
2. [Who Will Use It](#2-who-will-use-it)
3. [Arc and Circle Features Used](#3-arc-and-circle-features-used)
4. [Smart Contracts](#4-smart-contracts)
5. [Application Features](#5-application-features)
6. [Tool Stack and Why Each Was Chosen](#6-tool-stack-and-why-each-was-chosen)
7. [Running the Project](#7-running-the-project)
8. [Environment Variables](#8-environment-variables)
9. [Oracle Bot](#9-oracle-bot)
10. [Security Model and Audit Results](#10-security-model-and-audit-results)
11. [Known Issues and Current Limitations](#11-known-issues-and-current-limitations)
12. [Future Plans and Roadmap](#12-future-plans-and-roadmap)
13. [Deployed Contracts](#13-deployed-contracts)

---

## 1. Why This Project

Most people in the world do not hold savings or run businesses in USD. A factory worker in Dhaka earns in BDT. A freelancer in Lagos invoices in USD but spends in NGN. A small business in Buenos Aires prices in ARS. When these people want to use DeFi, stablecoins, or crypto rails, they face a core problem: the only liquid stablecoins are USD-denominated. Converting to USD and back every time means paying two FX spreads, dealing with slippage, and exposing themselves to dollar-to-local volatility every step of the way.

xReserve solves this by creating on-chain stablecoins denominated in local currencies — backed entirely by USDC, redeemable at any time, with no intermediary. A user in Bangladesh can hold bdtX without touching a bank. A developer in Nigeria can pay a contractor in ngnX. The reserve accounting is transparent and auditable on-chain.

The project is also a demonstration of what becomes possible when USDC is the native gas token on a chain. On Arc, you need no ETH, no MATIC, no separate gas wallet — you pay fees in USDC just like you pay for anything else. This makes xReserve genuinely accessible: a new user needs exactly one asset (USDC) to pay gas, mint tokens, and transact.

---

## 2. Who Will Use It

**People in high-inflation or FX-volatile countries** who want a stable store of value pegged to their local currency, without a bank account or custodian. They can hold bdtX, arsX, or ngnX and redeem back to USDC whenever they need international liquidity.

**Freelancers and remote workers** who earn in USDC (from clients abroad) but need to spend locally. They can mint local-currency stablecoins directly from their USDC earnings and use them in local payment flows.

**DeFi developers and protocol builders** who want to build on a multi-currency stable asset base. The FxToken ERC-20 standard is composable: any protocol can accept bdtX or eurX just like it accepts USDC.

**Businesses and DAOs** that need to denominate payroll, invoices, or treasury in a local currency but want USDC as the settlement layer. xReserve lets them hold EUR-denominated reserves on-chain without touching a bank.

**Blockchain researchers and students** learning how reserve-backed stablecoins work. All contract logic is open-source, audited, and heavily commented.

---

## 3. Arc and Circle Features Used

### Arc Testnet — Chain ID 5042002

Arc is Circle's purpose-built Layer-1 blockchain for stablecoin-native financial applications. xReserve is deployed on Arc Testnet and is designed specifically around Arc's unique properties.

**USDC as the native gas token.** On Arc, USDC is the native gas asset — the same token used for application-level transfers is the token used to pay transaction fees. There is no ETH, no MATIC, no separate gas wallet. Users who want to mint bdtX need only USDC: they pay gas in USDC and collateral in USDC. This is a fundamental UX improvement for non-crypto-native users.

**Sub-second finality.** Arc achieves deterministic finality in under one second using a Tendermint-based Proof-of-Authority consensus (Malachite). xReserve mints and redeems confirm almost instantly — no waiting for multiple block confirmations.

**Paris EVM target.** Arc's EVM targets the Paris hardfork. All three contracts (`XReserve.sol`, `XReserveFactory.sol`, `FxToken.sol`) are compiled with `evm_version = "paris"` in `foundry.toml` to avoid emitting the `PUSH0` opcode introduced in Shanghai, which Arc does not support.

**Stable, predictable fees.** Arc uses an EWMA-smoothed base fee denominated in USDC. Transaction fees are dollar-denominated and do not spike with ETH price volatility. This matters for a remittance or payments use case where cost predictability is important.

**Two USDC interfaces, one balance.** Arc exposes USDC both as a native asset (18-decimal) and as an ERC-20 (6-decimal, address `0x3600000000000000000000000000000000000000`). The contracts use the ERC-20 interface exclusively via `SafeERC20.safeTransferFrom` and `safeTransfer`, which is the correct approach for application-level logic on Arc.

### Circle CCTP — Cross-Chain Transfer Protocol

The Bridge tab uses Circle's Cross-Chain Transfer Protocol (CCTP) to move USDC from Ethereum Sepolia, Base Sepolia, or Arbitrum Sepolia to Arc Testnet before minting. CCTP works via a burn-and-mint mechanism with Circle's attestation service providing the cross-chain proof. The integration uses Circle's `@circle-fin/app-kit` SDK and `@circle-fin/adapter-viem-v2`. The four-step flow (Approve → Burn on source → Circle attestation → Mint on Arc) is tracked in real time with per-step status and explorer links.

### Circle Modular Wallets — Passkey / ERC-4337

The Passkey tab implements Circle Modular Wallets using `@circle-fin/modular-wallets-core`. This creates ERC-4337 smart contract wallets secured by WebAuthn (Face ID, fingerprint, or hardware security key) rather than a seed phrase or MetaMask. Key capabilities:

- **No seed phrase.** The wallet is bound to a device credential via WebAuthn. The user registers once with a username and biometric, and the browser stores the credential.
- **Gasless transactions via Circle Gas Station.** The `sendUserOperation` call includes `paymaster: true`, which routes through Circle's Gas Station paymaster. Gas fees are sponsored — users do not need to hold native USDC to pay gas when using the passkey wallet.
- **ERC-4337 UserOperations.** Transfers are sent as UserOps through a bundler client, not as regular EOA transactions. The `encodeTransfer` helper from `@circle-fin/modular-wallets-core` constructs the USDC transfer calldata.
- **Session persistence.** The P256 credential is saved to `localStorage` on the device so users are not asked to re-authenticate on every visit.

### Circle App Kit — Unified Balance

The Balance tab uses Circle's Unified Balance Kit (part of `@circle-fin/app-kit`) to display a user's USDC balance across Arc Testnet, Ethereum Sepolia, Base Sepolia, and Arbitrum Sepolia in one view. It also allows depositing into Circle Gateway, which combines USDC from multiple chains into a single spendable balance. This is the infrastructure layer that makes the Bridge feature useful: bridge USDC in, see it in your unified balance, mint a stablecoin.

### Circle Onramp (Buy tab)

The Buy tab integrates Circle's hosted onramp widget at `onramp.arc.io` via an iframe. It listens for `DEPOSIT_SUBMITTED` and `DEPOSIT_SETTLED` postMessage events from the widget to update the UI. This allows users to buy USDC with a debit card, Apple Pay, Google Pay, or bank transfer directly into their Arc wallet without leaving the app. The Circle Onramp Kit (`@circle-fin/app-kit` + `kit.onramp`) is scaffolded for full integration once a production Onramp API key is available.

### xReserve (Circle Product)

Circle's xReserve is interoperability infrastructure that lets blockchain teams deploy USDC-backed stablecoins on their own blockchains. The xReserve contracts on Arc hold USDC in reserve to back the local-currency stablecoins issued on that chain, making them interoperable with the broader USDC network. This project is directly inspired by and architecturally aligned with Circle's xReserve design: USDC is held in a reserve smart contract, and local-currency tokens are minted when USDC is deposited. The key difference is that this project's factory is permissionlessly extendable — any currency code can be registered by the owner, and the reserve accounting is per-currency-pool rather than chain-wide.

---

## 4. Smart Contracts

All contracts are in `contracts/`. They are compiled with Solidity 0.8.28, optimizer enabled at 200 runs, `evm_version = "paris"`.

### XReserveFactory.sol — the core contract

`XReserveFactory` is the heart of the system. It:

- Deploys a new `FxToken` ERC-20 for each currency when `createCurrency` is called by the owner.
- Accepts USDC deposits via `mint(code, usdcAmount)` and issues the corresponding fxToken amount to the depositor.
- Burns fxTokens via `redeem(code, fxAmount)` and returns the proportional USDC share to the user.
- Tracks a separate USDC reserve pool (`usdcReserve[code]`) for each currency, so a problem with one currency cannot affect another.
- Holds an on-chain forex rate for each currency, set by a trusted oracle address via `setRate` or `setRates`.
- Enforces a 1-hour oracle rate staleness check: minting a new currency (bootstrap mint) reverts if the rate has not been updated within the last hour.
- Enforces a ±50x oracle rate deviation cap to prevent a compromised oracle from draining a pool with an extreme rate flip.
- Uses `Ownable2Step` (two-step ownership transfer with pending acceptance) to prevent accidental ownership loss.
- Uses `Pausable` for emergency pause of minting — but `redeem` is intentionally NOT gated by `whenNotPaused`. Users can always exit.
- Uses `ReentrancyGuard` on both `mint` and `redeem`.
- Follows Checks-Effects-Interactions ordering on `redeem` (state updated before external transfer).
- Has a `rescueERC20` function that prevents the owner from withdrawing USDC that is needed to back outstanding fxTokens.
- Disables `renounceOwnership` (reverts if called) so the contract can never become ownerless.

**Mint pricing — why pro-rata, not always oracle rate:**

The first mint of a currency (bootstrap) uses the oracle rate to set the initial scale. All subsequent mints use pro-rata share issuance: `fxOut = usdcIn * totalSupply / poolUsdc`. This is a deliberate design decision from the audit process. If every mint used the live oracle rate, a rising rate would allow new minters to extract value from existing holders (FX arbitrage drain). The pro-rata model ensures every depositor gets a fair share of the reserve pool regardless of rate movements. The UI displays the pro-rata estimate (not the oracle rate estimate) so users see what they will actually receive.

### FxToken.sol — per-currency ERC-20

`FxToken` is a minimal ERC-20 with `mint` and `burn` functions, both restricted to `onlyOwner`. The owner is always `XReserveFactory` (set at deploy time). Users never interact with `FxToken` directly — they interact with the factory, which calls mint/burn on their behalf. Decimals are 6 to match USDC.

### XReserve.sol — legacy single-token xUSD

The original single-currency version of the contract, deployed before the factory model was adopted. It mints `xUSD` tokens 1:1 against USDC. It is kept deployed for reference and backward compatibility but is not used by the main frontend. The factory model supersedes it.

### Audit and testing

All three contracts went through a full security review (two independent reviewers at max severity + Slither static analysis). 111 unit tests pass (53 for XReserve, 58 for XReserveFactory). Two invariant suites ran 256,000 fuzzing calls each with zero revert violations.

The two non-actionable findings:
- `PUSH0` opcode risk: already mitigated by `evm_version = "paris"` in `foundry.toml`.
- Pro-rata vs live-rate pricing: intentional design decision, not a bug.
- Slither `timestamp` low: the 1-hour staleness window is too wide to be meaningfully manipulated by a few-second miner adjustment.

---

## 5. Application Features

### Tab 1 — Mint

The main interface. Connect a MetaMask (or any injected) wallet, select a currency from the 25-country dropdown, enter a USDC amount, and mint the corresponding fxToken. The two-step approval flow (Approve USDC → Mint) is handled automatically. The UI shows:

- Live forex rate from open.er-api.com (5-minute cache, frankfurter.app fallback)
- A "you receive" estimate using the correct formula (bootstrap vs pro-rata, matching the contract exactly)
- Your USDC balance with a "Max" button
- Currency ticker supply and USDC reserve for the selected currency
- A colored freshness dot (green / yellow / red) on the currency selector showing how fresh the on-chain oracle rate is
- A price impact warning if your deposit is more than 10% of the pool
- A rate staleness warning if the oracle rate is older than 55 minutes
- A "currency not registered" notice if the owner has not yet called `createCurrency` for this token
- After success: two buttons — "View Transaction" and "Event Log" (both link to ArcScan, the second deep-links to the `#eventlog` anchor)

The Redeem tab works the same way in reverse: burn fxTokens, receive proportional USDC back. Redeem is always available even if mint is paused.

**My Portfolio** section below the main card shows all fxTokens the connected wallet holds, with:
- Balance and estimated USDC value
- Token contract address with a copy button and ArcScan link
- Pool stats (your balance / total supply / USDC reserve)
- Quick-redeem button that pre-selects the currency and switches to the Redeem tab

### Tab 2 — Bridge

Brings USDC from another testnet (Ethereum Sepolia, Base Sepolia, Arbitrum Sepolia) to Arc Testnet via Circle CCTP. The user selects a source chain, enters an amount, and clicks Bridge. The UI switches the wallet to the source chain, uses AppKit to execute the CCTP burn-and-mint, and tracks each of the four steps (Approve, Burn, Attestation, Mint on Arc) with live status and per-step explorer links.

### Tab 3 — Passkey

Lets users create or log into a Circle Modular Wallet secured by a biometric passkey (Face ID, fingerprint, or hardware key). No MetaMask needed. The wallet is an ERC-4337 smart contract account on Arc Testnet. Once logged in, users can send USDC gaslessly (gas is sponsored by Circle Gas Station). Requires a Circle Console Client Key and domain configuration (see Environment Variables).

### Tab 4 — Balance

Displays the user's USDC balance across Arc Testnet, Ethereum Sepolia, Base Sepolia, and Arbitrum Sepolia in one unified view using Circle's Unified Balance Kit. Also shows the combined Circle Gateway balance. Users can deposit into Gateway (which pools USDC across chains for instant cross-chain transfers) with one click.

### Tab 5 — Buy

Embeds Circle's hosted onramp widget via iframe. Lets users purchase USDC with a bank transfer, debit card, Apple Pay, or Google Pay, with delivery directly to their Arc wallet address. The widget fires `DEPOSIT_SUBMITTED` and `DEPOSIT_SETTLED` events that the app listens to and reflects in the UI.

### Tab 6 — History

Shows the connected wallet's mint and redeem history (the `Minted` and `Redeemed` events from `XReserveFactory`), read from the ArcScan explorer API. Shows up to 50 entries, newest first. Each entry shows the direction (mint/redeem), currency ticker, amounts in both directions, a time-ago label, and an ArcScan link to the transaction.

### Tab 7 — Portfolio

Shows the connected wallet's xReserve holdings in a dark "finance bento" dashboard, all read live from Arc Testnet: portfolio value in redeemable USDC, a stream chart of your net deposits per token, an allocation gauge, value compared with what you deposited, your wallet USDC, your share of each pool, recent mints and redeems, deposits versus withdrawals, your top holdings, and your daily volume. "Value vs deposited" is measured in USDC and covers mint/redeem activity on this wallet only. Tokens received by transfer are not counted as deposits.

### Tab 8 — Reserve

A public reserve health dashboard — no wallet required. Shows:
- Total USDC locked in the factory contract (live on-chain read)
- Per-currency table: currency name and ticker, on-chain oracle rate, USDC reserve, total fxToken supply, oracle freshness dot, last-updated age, ArcScan link to the token contract
- Color-coded freshness: green (< 30 min), yellow (30–55 min), red (> 55 min, minting blocked)
- A legend explaining the dot colors
- A note on running the oracle bot to keep rates fresh

### Oracle Bot

`scripts/oracle-bot.ts` is a server-side script that automatically pushes fresh forex rates to the factory every 30 minutes. It:
- Fetches USD rates from open.er-api.com (with frankfurter.app fallback)
- Checks which currencies are registered on-chain (skips unregistered ones)
- Scales rates to the on-chain format (fxRate × 10^6, integer)
- Calls `XReserveFactory.setRates()` in a single batch transaction
- Logs all activity to stdout
- Supports `DRY_RUN=true` to test without sending a transaction
- Run with: `ORACLE_PRIVATE_KEY=0x… bun run oracle:bot`

---

## 6. Tool Stack and Why Each Was Chosen

| Tool | Version | Why |
|---|---|---|
| **Arc Testnet** | Chain ID 5042002 | USDC as native gas — users need only one asset. Sub-second finality. Built for stablecoin apps. |
| **Solidity** | 0.8.28 | Latest stable, full `custom error` support, `unchecked` math, `immutable`. |
| **Foundry** | latest | Fast Solidity test runner. forge test runs in seconds. Fuzz testing, invariants, gas reports built in. |
| **OpenZeppelin Contracts** | 5.1.0 | Battle-tested base contracts: ERC20, Ownable2Step, Pausable, ReentrancyGuard, SafeERC20. |
| **React 18** | 18.3.1 | Concurrent rendering, hooks-first. Standard choice for interactive onchain UIs. |
| **Vite 6** | 6.0.5 | Instant HMR. ES module native. No webpack config overhead. |
| **TypeScript** | 7.0 | Strict types catch ABI mismatches, unit amount bugs, and missing null checks before runtime. |
| **wagmi v2** | 2.19.5 | React hooks for Ethereum: `useReadContract`, `useWriteContract`, `useWaitForTransactionReceipt`. Handles RPC transport, caching, refetch. |
| **viem v2** | 2.56.3 | Low-level Ethereum TypeScript client. Used for ABI encoding, `getLogs`, `getBlock`, type-safe contract reads. Wagmi's underlying transport. |
| **ConnectKit** | 1.9.2 | Polished wallet connection modal (MetaMask, WalletConnect, Coinbase Wallet). One component, handles chain switching. |
| **@circle-fin/app-kit** | 1.16.0 | Circle's App Kit: wraps CCTP (Bridge Kit), Unified Balance Kit, Onramp Kit in one SDK. Used for bridge and unified balance features. |
| **@circle-fin/adapter-viem-v2** | 1.19.0 | Connects the user's wagmi/viem wallet to Circle App Kit's bridge and balance flows. |
| **@circle-fin/modular-wallets-core** | 1.0.16 | Circle's Modular Wallets SDK: passkey credential creation, WebAuthn-based smart accounts, bundler client, Gas Station paymaster. |
| **Tailwind CSS** | 3.4.17 | Utility-first CSS. No style files to maintain. Design tokens in `index.css` CSS variables. |
| **Sonner** | 1.7.1 | Lightweight, beautiful toast notifications. One `toast.success` / `toast.error` call. |
| **lucide-react** | 0.468.0 | Consistent icon set. SVG-based, tree-shaken. |
| **Bun** | latest | Fast JS runtime and package manager. Replaces Node + npm. `bun install` is significantly faster. |
| **oxlint** | 1.80.0 | Fast Rust-based linter. Type-aware rules catch `no-misused-promises`, `unsafe-assignment`, React-specific issues. |
| **open.er-api.com** | — | Free forex rate API, no key required. 5-minute cache in the frontend. Frankfurter.app used as fallback. |

---

## 7. Running the Project

### Prerequisites

- [Bun](https://bun.sh) (install with `curl -fsSL https://bun.sh/install | bash`)
- [Foundry](https://getfoundry.sh) for contract work (`curl -L https://foundry.paradigm.xyz | bash`)
- MetaMask or any EIP-1193 browser wallet for the Mint/Redeem/Portfolio features
- Arc Testnet added to your wallet (Chain ID: 5042002, RPC: `https://rpc.arc.io/testnet`)

### Install and run

```bash
bun install
bun run dev
```

The app runs at `http://localhost:5173`.

### Contract commands

```bash
bun run contracts:build   # forge build
bun run contracts:test    # forge test
```

### Lint and typecheck

```bash
bun run check             # runs oxlint + tsc --noEmit
```

### Oracle bot

```bash
ORACLE_PRIVATE_KEY=0x… bun run oracle:bot
# Add DRY_RUN=true to test without sending a transaction
```

---

## 8. Environment Variables

Create a `.env` file at the project root. All `VITE_` variables are exposed to the browser.

| Variable | Required | Purpose |
|---|---|---|
| `VITE_CLIENT_KEY` | For Passkey tab | Circle Console Client Key for Modular Wallets. Create in Circle Console → Keys → Client Keys. |
| `VITE_CLIENT_URL` | For Passkey tab | Modular Wallets endpoint. Default: `https://modular-sdk.circle.com/v1/rpc/w3s/buidl-wallet`. |
| `ORACLE_PRIVATE_KEY` | For oracle bot | Private key of the wallet set as `oracle` on the factory. Used only by the oracle bot script, never the frontend. |
| `CIRCLE_API_KEY` | Optional | Circle Developer API Key. Required only if integrating Circle developer-controlled wallets or SCP directly. |
| `CIRCLE_ENTITY_SECRET` | Optional | Circle entity secret. Required alongside `CIRCLE_API_KEY` for developer-controlled wallet operations. |

The Passkey tab shows a setup notice when `VITE_CLIENT_KEY` is not set.

For the Passkey tab to work, complete this Circle Console setup:
1. Console → Keys → Client Keys → Create Key → Web → set Allowed Domain to your preview hostname.
2. Console → Wallets → Modular Wallets → Configurator → Passkeys → set Domain Name to the same hostname.

---

## 9. Oracle Bot

The oracle bot must be running for users to mint any currency. The factory requires a fresh rate (less than 1 hour old) for every bootstrap mint (first mint of a currency). If the bot is not running and rates go stale, minting reverts.

```
scripts/oracle-bot.ts
```

Environment variables:

| Variable | Default | Purpose |
|---|---|---|
| `ORACLE_PRIVATE_KEY` | — | Required (unless `DRY_RUN=true`). Private key of the oracle wallet (`0x5B12Ce46C7194aD57d143bC22847224047b1Ef42` on testnet). |
| `INTERVAL_SECONDS` | `1800` | How often to push rates (seconds). Default is 30 minutes. |
| `DRY_RUN` | `false` | Set to `true` to fetch and log rates without sending a transaction. |

For production use, run this as a systemd service or a cron job. A simple cron entry:

```
*/30 * * * * ORACLE_PRIVATE_KEY=0x… /usr/local/bin/bun /path/to/scripts/oracle-bot.ts >> /var/log/oracle-bot.log 2>&1
```

---

## 10. Security Model and Audit Results

### Trust assumptions

- **USDC collateral is immutable.** The `usdc` address in the factory is set at deploy time and cannot be changed. No rug vector via token address swap.
- **Redeem is never pausable.** `redeem()` has no `whenNotPaused` modifier. Funds are always withdrawable even if the owner calls `pause()`.
- **Oracle can only set rates, not withdraw funds.** The oracle address is a separate role from owner. It can call `setRate` and `setRates` only. It cannot pause, create currencies, or rescue tokens.
- **Owner cannot drain the reserve.** `rescueERC20` checks that remaining USDC balance after rescue is at least equal to the sum of all `usdcReserve` mappings. Over-extraction reverts.
- **Ownership renunciation is disabled.** `renounceOwnership()` always reverts. The contract can never become ownerless.
- **Two-step ownership transfer.** `Ownable2Step` requires the new owner to explicitly call `acceptOwnership()`. A typo in the new owner address cannot accidentally transfer control.
- **Oracle rate deviation cap.** A new rate that is more than 50x or less than 1/50x of the previous rate is rejected. This limits the damage a compromised oracle can do in one transaction.
- **Per-currency isolated pools.** Each currency has its own `usdcReserve` mapping. A problem in one pool (e.g. zero reserve, stale rate) does not affect other currencies.

### Audit summary

Three full audit passes (two independent security reviewers + Slither static analysis at max severity) on all three production contracts. 111 unit tests pass. Two invariant suites with 256,000 fuzzing calls each — zero violations.

Final finding count: **0 actionable findings.** All flagged items were either already mitigated (`PUSH0` by `evm_version = "paris"`), intentional design decisions (pro-rata pricing), or low-severity/no-impact (miner timestamp manipulation of a 1-hour window).

This review is not a substitute for a paid third-party audit before mainnet deployment.

---

## 11. Known Issues and Current Limitations

### Currencies must be registered before minting

The factory owner must call `createCurrency(code, name, symbol)` for each currency before users can mint it. Until this is done, the UI shows a "currency not registered" notice and the mint button is disabled. This is a one-time admin setup task. An admin panel UI (owner-only) is a planned feature.

### Oracle rates must be pushed before bootstrap mint

The first mint of each currency (when supply is 0) requires a fresh oracle rate. The oracle bot must be running and have pushed a rate within the last hour. If rates are stale, the mint reverts with `RateStale`. The Reserve tab's freshness dots show the current state.

### Oracle is a single EOA

The current oracle is the platform deployer wallet (`0x5B12Ce46C7194aD57d143bC22847224047b1Ef42`). On testnet this is fine. For mainnet, the oracle role should be a multisig or a decentralized oracle aggregator (e.g. Chainlink, Pyth) to avoid single-point-of-failure on rate integrity.

### Bridge tab requires testnet USDC on the source chain

To use the Bridge tab, the user needs USDC on Ethereum Sepolia, Base Sepolia, or Arbitrum Sepolia. These are separate from Arc Testnet USDC. The user must get testnet USDC from each chain's faucet separately.

### Passkey tab requires Circle Console setup

The Passkey tab is non-functional until the user completes Circle Console domain configuration and adds `VITE_CLIENT_KEY` to `.env`. Without it, the panel shows a setup notice.

### History and Portfolio depend on the ArcScan explorer API

The public Arc Testnet RPC rejects log queries over roughly 1,000 blocks (about 8 minutes), so the History and Portfolio tabs read events from the ArcScan explorer API instead. If that API is down or rate-limited, history is unavailable, though live balances still load. A production deployment would use its own event indexer.

### Buy tab is an iframe

The Buy tab embeds Circle's hosted onramp at `onramp.arc.io` in an iframe. Circle's Onramp Kit for full programmatic session-based integration requires a separate Onramp API key (obtained from Circle Console → App Kits → Onramp Kit). The current iframe integration works for demonstration but does not have full session control or KYB integration.

### No admin UI yet

Registering currencies and setting initial rates requires calling contract functions directly (e.g. via ArcScan's write interface or the oracle bot). A built-in admin panel for the owner wallet is on the roadmap.

### Arc Testnet only

The app is deployed on Arc Testnet and is not production-ready. All funds are testnet USDC with no real value. Mainnet deployment would require a paid security audit, admin controls, and multisig ownership.

---

## 12. Future Plans and Roadmap

### Near-term (v1.1)

- **Admin panel.** An owner-only tab (hidden unless connected wallet === factory owner) for registering currencies, setting initial rates, pausing/unpausing, and rescuing stuck tokens. This would remove the need for direct contract calls.
- **Oracle bot as a hosted service.** Deploy the oracle bot to a cloud function or a self-hosted node so rates are pushed automatically without manual intervention.
- **Faucet integration.** Wire the "Get test USDC" button to Circle's faucet API directly in the app so new users can fund their wallet without leaving.
- **Multi-currency mint.** Let the user split a single USDC deposit across multiple currencies in one transaction using Multicall.
- **Better mobile layout.** Bottom navigation bar for mobile, full-screen currency selector, haptic feedback on transaction success.

### Medium-term (v1.2)

- **Decentralized oracle.** Replace the single-EOA oracle with a Chainlink price feed or Pyth oracle for each currency. This removes the single point of failure on rate integrity and enables mainnet deployment.
- **Governance token.** A lightweight governance mechanism (snapshot or on-chain) for decisions like adding new currencies, changing fee parameters, and upgrading oracle sources.
- **Fee model.** A small mint/redeem fee (e.g. 0.1%) collected into a protocol treasury. This makes the system self-sustaining for oracle bot operating costs.
- **Subgraph indexer.** Deploy a The Graph subgraph to index all `Minted`, `Redeemed`, `RateUpdated`, and `CurrencyCreated` events. This would unlock unlimited history in the History tab and enable analytics dashboards.
- **Liquidity pools.** Integrate with Arc-native AMM protocols to enable fxToken-to-fxToken swaps (e.g. bdtX to ngnX) without going through USDC.

### Long-term (v2.0)

- **Mainnet deployment.** After a paid third-party audit, multisig ownership, and a decentralized oracle, deploy to Arc Mainnet. At that point USDC collateral has real value and every redemption guarantee is a real financial commitment.
- **Cross-chain fxTokens via CCTP.** Use CCTP to make fxTokens transferable across chains. A user could hold bdtX on Base and redeem it on Arc, with the USDC settlement happening cross-chain.
- **Yield-bearing reserve.** Integrate with a yield protocol (e.g. Aave, Compound on Arc when available) to put idle reserve USDC to work. Yield could fund oracle costs or be distributed to fxToken holders as a native yield.
- **Fiat off-ramp.** Partner with a Circle-licensed money transmitter to let users redeem fxTokens directly to a local bank account or mobile money wallet (M-Pesa, bKash, etc.).
- **Compliance module.** Add an optional blocklist/allowlist module for jurisdictions where on-chain stablecoin issuance requires KYC. This would be opt-in per currency code.

---

## 13. Deployed Contracts

| Contract | Address | Chain | Explorer |
|---|---|---|---|
| XReserveFactory | `0x69c025a6d12262620a132d6fb482c72d521a5385` | Arc Testnet | [View on ArcScan](https://explorer.testnet.arc.io/address/0x69c025a6d12262620a132d6fb482c72d521a5385) |
| XReserve (xUSD, legacy) | `0xe7c046b205e7324c9ea567321bf93bcd7f157c25` | Arc Testnet | [View on ArcScan](https://explorer.testnet.arc.io/address/0xe7c046b205e7324c9ea567321bf93bcd7f157c25) |
| USDC (collateral) | `0x3600000000000000000000000000000000000000` | Arc Testnet | [View on ArcScan](https://explorer.testnet.arc.io/address/0x3600000000000000000000000000000000000000) |

**Factory roles:**
- Owner and Oracle: `0x5B12Ce46C7194aD57d143bC22847224047b1Ef42` (platform deployer wallet, testnet only)
- FxToken contracts: deployed by the factory when `createCurrency` is called. Check the Reserve tab for per-currency addresses.

---

## Supported Currencies (25)

| Flag | Currency | Ticker | Code |
|---|---|---|---|
| 🇧🇩 | Bangladeshi Taka | bdtX | BDT |
| 🇪🇺 | Euro | eurX | EUR |
| 🇬🇧 | British Pound | gbpX | GBP |
| 🇮🇳 | Indian Rupee | inrX | INR |
| 🇯🇵 | Japanese Yen | jpyX | JPY |
| 🇦🇷 | Argentine Peso | arsX | ARS |
| 🇸🇦 | Saudi Riyal | sarX | SAR |
| 🇿🇼 | Zimbabwean Dollar | zwlX | ZWL |
| 🇳🇬 | Nigerian Naira | ngnX | NGN |
| 🇵🇰 | Pakistani Rupee | pkrX | PKR |
| 🇨🇦 | Canadian Dollar | cadX | CAD |
| 🇦🇺 | Australian Dollar | audX | AUD |
| 🇨🇭 | Swiss Franc | chfX | CHF |
| 🇧🇷 | Brazilian Real | brlX | BRL |
| 🇨🇳 | Chinese Yuan | cnyX | CNY |
| 🇲🇽 | Mexican Peso | mxnX | MXN |
| 🇦🇪 | UAE Dirham | aedX | AED |
| 🇿🇦 | South African Rand | zarX | ZAR |
| 🇰🇷 | South Korean Won | krwX | KRW |
| 🇹🇷 | Turkish Lira | tryX | TRY |
| 🇸🇬 | Singapore Dollar | sgdX | SGD |
| 🇮🇩 | Indonesian Rupiah | idrX | IDR |
| 🇵🇭 | Philippine Peso | phpX | PHP |
| 🇸🇪 | Swedish Krona | sekX | SEK |
| 🇹🇭 | Thai Baht | thbX | THB |

---

*Built with [Arc Studio](https://studio.arc.io) — money-powered apps in minutes.*
