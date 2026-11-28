# xReserve — Function Reference

> প্রতিটা function কী করে, কোথায় থাকে, কখন call হয় — সব এক জায়গায়।

---

## সূচি (Table of Contents)

1. [App.tsx — Main Application](#1-apptsx--main-application)
   - [Hooks](#hooks)
   - [Helper Functions](#helper-functions)
   - [Event Handlers](#event-handlers)
   - [Derived Values](#derived-values)
   - [Components](#components)
2. [HistoryPanel.tsx](#2-historypaneltsx)
3. [DashboardPanel.tsx](#3-dashboardpaneltsx)
4. [BridgePanel.tsx](#4-bridgepaneltsx)
5. [PasskeyPanel.tsx](#5-passkeypaneltsx)
6. [UnifiedBalancePanel.tsx](#6-unifiedbalancepaneltsx)
7. [OnrampPanel.tsx](#7-onramppaneltsx)
8. [scripts/oracle-bot.ts](#8-scriptsoracle-botts)
9. [Smart Contracts](#9-smart-contracts)
   - [XReserveFactory.sol](#xreservefactorysol)
   - [XReserve.sol (Legacy)](#xreservesol-legacy)
   - [FxToken.sol](#fxtokensol)

---

## 1. App.tsx — Main Application

`src/App.tsx` হলো পুরো app-এর মূল ফাইল। এখানে wallet connection, mint/redeem flow, forex rate, এবং সব sub-panel render হয়।

---

### Hooks

#### `useForexRates()`
**ধরন:** Custom React Hook  
**ফাইল:** `src/App.tsx` (line ~110)

Live USD forex rates fetch করে। দুটো API ব্যবহার করে — primary আর fallback।

| কাজ | বিবরণ |
|---|---|
| **Primary API** | `https://open.er-api.com/v6/latest/USD` |
| **Fallback API** | `https://api.frankfurter.app/latest?from=USD` |
| **Cache** | 5 মিনিট in-memory cache (page reload না করলেও কাজ করে) |
| **Return** | `{ rates, loading, error, updatedAt, refresh }` |

`refresh()` call করলে cache clear হয়ে নতুন rate fetch হয়।

---

#### Wagmi Read Hooks (on-chain reads)

| Hook Variable | Contract Function | কী পড়ে |
|---|---|---|
| `usdcBalance` | `ERC20.balanceOf(address)` | Connected wallet-এর USDC balance |
| `usdcAllowance` | `ERC20.allowance(owner, spender)` | Factory-কে দেওয়া USDC spending permission |
| `fxTokenAddress` | `Factory.tokens(code)` | নির্বাচিত currency-র FxToken contract address |
| `fxBalance` | `ERC20.balanceOf(address)` | Connected wallet-এর fxToken balance (e.g. bdtX) |
| `fxSupply` | `ERC20.totalSupply()` | নির্বাচিত currency-র মোট circulating supply |
| `usdcReserve` | `Factory.usdcReserve(code)` | এই currency-র জন্য factory-তে locked USDC |
| `onChainRateUpdatedAt` | `Factory.rateUpdatedAt(code)` | Oracle শেষ কখন rate push করেছে (Unix timestamp) |
| `fxAllowance` | `ERC20.allowance(owner, spender)` | Factory-কে দেওয়া fxToken spending permission (redeem-এর জন্য) |

---

#### `refetchAll()`
**ধরন:** `useCallback`

Mint বা redeem confirm হওয়ার পরে সব on-chain read একসাথে আবার fetch করে। Balance, allowance, supply, reserve — সব update হয়।

---

### Helper Functions

#### `fmt(n, decimals, dp?)`
```typescript
function fmt(n: bigint | undefined, decimals: number, dp = 4): string
```
`bigint` (on-chain amount) → human-readable string।  
উদাহরণ: `fmt(1_000_000n, 6)` → `"1.00"`

---

#### `fmtFiat(amount, symbol)`
```typescript
function fmtFiat(amount: number, symbol: string): string
```
USD amount-কে local currency symbol সহ format করে।  
উদাহরণ: `fmtFiat(100, '৳')` → `"৳100.00"`

---

#### `parseOnchainError(err)`
```typescript
function parseOnchainError(err: unknown): string
```
Contract revert error message parse করে user-friendly Bangla/English message দেয়।

| Revert Reason | দেখানো Message |
|---|---|
| `user rejected` | "Transaction cancelled." |
| `RateStale` | "Forex rate is stale (>1h). Oracle needs to update." |
| `RateNotSet` | "No rate set for this currency yet." |
| `CurrencyNotFound` | "Currency not yet registered on-chain." |

---

### Event Handlers

#### `handleApproveUsdc()`
USDC-তে factory-কে `approve` করে। Mint করার আগে একবার call করতে হয় (যদি allowance কম থাকে)।

```
User → USDC.approve(factory, amount) → on-chain
```

---

#### `handleApproveFx()`
fxToken-এ factory-কে `approve` করে। Redeem করার আগে একবার call করতে হয়।

```
User → fxToken.approve(factory, amount) → on-chain
```

---

#### `handleMint()`
Factory-তে `mint()` call করে — USDC নিয়ে fxToken দেয়।

```
User → XReserveFactory.mint(currencyCode, usdcAmount) → on-chain
     ← fxToken credited to user
```

---

#### `handleRedeem()`
Factory-তে `redeem()` call করে — fxToken burn করে USDC ফেরত দেয়।

```
User → XReserveFactory.redeem(currencyCode, fxAmount) → on-chain
     ← USDC returned to user
```

---

#### `handlePrimary()`
**সব কিছু এক জায়গায় handle করা।** Primary CTA button-এর click handler।

```
যদি wrong chain → switchChain()
যদি mint tab:
  যদি allowance কম → handleApproveUsdc()
  না হলে → handleMint()
যদি redeem tab:
  যদি allowance কম → handleApproveFx()
  না হলে → handleRedeem()
```

---

#### `handleTabSwitch(next)`
Mint ↔ Redeem tab switch করে। Amount clear করে, সব pending transaction reset করে।

---

#### `handleCurrencySelect(c)`
Dropdown থেকে currency বদলানো হলে call হয়। Amount clear করে, নতুন currency-র on-chain data refetch করে।

---

### Derived Values

| Variable | কী হিসাব করে |
|---|---|
| `fxOutEstimate` | Mint করলে কত fxToken পাবে। Bootstrap হলে `usdcIn × rate`, না হলে `usdcIn × supply / reserve` |
| `usdcOutEstimate` | Redeem করলে কত USDC ফেরত পাবে। `fxIn × reserve / supply` |
| `needsUsdcApproval` | Mint-এর আগে approve লাগবে কিনা (`allowance < amount`) |
| `needsFxApproval` | Redeem-এর আগে approve লাগবে কিনা |
| `priceImpactPct` | Mint amount, pool size-এর কত % — ≥10% হলে warning দেখায় |
| `rateFreshness` | On-chain oracle rate কতটা fresh: `green` (<30min), `yellow` (30-55min), `red` (>55min) |
| `freshDotColor` | Currency selector-এর পাশের রঙিন dot-এর color |
| `btnLabel` | Primary CTA button-এ কী লেখা দেখাবে (state অনুযায়ী) |
| `btnDisabled` | Button কখন disabled থাকবে |

---

### Components

#### `PortfolioSection({ address, rates, onSelectCurrency, onSwitchTab })`
**ফাইল:** `src/App.tsx` (line ~203)

Connected wallet-এর সব fxToken holdings দেখায়। প্রতিটা currency-র জন্য আলাদা আলাদা `useReadContract` hook call করে (25 currencies × 3 reads = 75 calls)।

| কী দেখায় | কোথা থেকে |
|---|---|
| Token balance | `ERC20.balanceOf(address)` |
| USDC equivalent | `balance × reserve / supply` (pro-rata) |
| Token contract address | `Factory.tokens(code)` |
| Total supply | `ERC20.totalSupply()` |
| USDC reserve | `Factory.usdcReserve(code)` |
| "Redeem →" button | `onSelectCurrency` + `onSwitchTab('redeem')` call করে |
| ArcScan link | `buildAddressExplorerUrl(chainId, tokenAddress)` |

---

#### `useCopyAddress()`
```typescript
function useCopyAddress(): { copied: string | null; copy: (addr: string) => void }
```
Address copy button-এর জন্য tiny hook। `copy(addr)` call করলে clipboard-এ copy হয়, 2 সেকেন্ড পরে "Copied" state clear হয়।

---

## 2. HistoryPanel.tsx

`src/HistoryPanel.tsx` — Connected wallet-এর সব past mint/redeem transaction দেখায়।

---

#### `load()`
```typescript
async function load(): Promise<void>
```
**মূল function।** Chain থেকে on-chain events পড়ে।

```
1. Latest block number নাও
2. Last 10,000 blocks scan করো
3. Minted events filter করো (user = connected address)
4. Redeemed events filter করো (user = connected address)
5. Block number অনুযায়ী sort করো, top 50 রাখো
6. প্রতিটা block-এর timestamp fetch করো (time ago দেখানোর জন্য)
```

**Events read করা হয়:**
- `Minted(string indexed code, address indexed user, uint256 usdcIn, uint256 fxOut)`
- `Redeemed(string indexed code, address indexed user, uint256 fxIn, uint256 usdcOut)`

---

#### `fmtAmount(n, dec)`
`bigint` amount → human-readable string (HistoryPanel local version)।

---

#### `timeAgo(ts)`
Unix timestamp → "5m ago", "2h ago", "3d ago" format।

---

## 3. DashboardPanel.tsx

`src/DashboardPanel.tsx` — Public reserve health dashboard। Wallet ছাড়াই দেখা যায়।

---

#### `getFreshness(updatedAt)`
```typescript
function getFreshness(updatedAt: bigint | undefined): { color: string; label: string }
```
On-chain `rateUpdatedAt` timestamp থেকে freshness হিসাব করে।

| বয়স | Color | মানে |
|---|---|---|
| শূন্য / unset | ধূসর `#94a3b8` | Rate set হয়নি |
| < 30 মিনিট | সবুজ `#10b981` | Fresh — মিন্ট সম্ভব |
| 30–55 মিনিট | হলুদ `#f59e0b` | Aging — আপডেট হবে শীঘ্রই |
| > 55 মিনিট | লাল `#ef4444` | Stale — মিন্ট block হবে (60min limit) |

---

#### `FreshnessDot({ updatedAt })`
`getFreshness()` ব্যবহার করে colored dot render করে। Hover করলে tooltip দেখায়।

---

#### `ageLabel(updatedAt)`
Unix timestamp → "5m ago" / "2h ago" string।  
`performance.timeOrigin + performance.now()` ব্যবহার করে (React Compiler lint rule মেনে — `Date.now()` impure বলে ধরা হয়)।

---

#### `fmtU(n, dec)`
`bigint` → formatted string with 2 decimal places।

---

#### `CurrencyRow({ code, name, flag, ticker, refetchKey })`
প্রতিটা currency-র জন্য একটা row। নিজে নিজে 5টা `useReadContract` call করে:
- `Factory.tokens(code)` — registered কিনা
- `Factory.usdcReserve(code)` — কত USDC locked
- `Factory.rates(code)` — on-chain oracle rate
- `Factory.rateUpdatedAt(code)` — কখন rate set হয়েছে
- `ERC20.totalSupply()` — মোট token supply

Currency registered না হলে `null` return করে (row দেখায় না)।

---

#### `TotalLocked({ refetchKey })`
Factory contract-এর মোট USDC balance দেখায়।  
`ERC20.balanceOf(factoryAddress)` read করে।

---

#### `Legend()`
Freshness dot color legend render করে।

---

#### `DashboardPanel` (default export)
`refetchKey` state দিয়ে সব child component-কে force-refresh করে। "Refresh" button click করলে `refetchKey` বাড়ে, সব rows নতুন data load করে।

---

## 4. BridgePanel.tsx

`src/BridgePanel.tsx` — Circle CCTP দিয়ে অন্য chain থেকে Arc Testnet-এ USDC bridge করে।

---

#### `resetSteps()`
4টা CCTP step-কে `pending` state-এ reset করে। নতুন bridge শুরু করার আগে call হয়।

---

#### `handleBridge()`
```typescript
async function handleBridge(): Promise<void>
```
**মূল bridge function।**

```
1. Source chain-এ wallet switch করো (wagmi switchChainAsync)
2. Wallet provider থেকে viem adapter তৈরি করো
3. AppKit.bridge() call করো:
   { from: { adapter, chain: source.kitId },
     to:   { adapter, chain: 'Arc_Testnet' },
     amount }
4. 'bridgeStep' events শুনে step tracker update করো:
   - approve: USDC approve on source chain
   - burn: USDC burn on source chain
   - fetchAttestation: Circle-এর attestation service অপেক্ষা
   - mint: Arc Testnet-এ USDC mint
5. Success হলে toast show করো
```

**Uses:** `@circle-fin/app-kit` (Bridge Kit), `@circle-fin/adapter-viem-v2`

---

## 5. PasskeyPanel.tsx

`src/PasskeyPanel.tsx` — Circle Modular Wallets। MetaMask ছাড়া fingerprint/Face ID দিয়ে wallet।

---

#### `getTransports()`
```typescript
function getTransports(): { passkeyTransport, modularTransport }
```
Circle Modular Wallets-এর দুটো transport তৈরি করে:
- `passkeyTransport` — WebAuthn registration/login-এর জন্য
- `modularTransport` — Smart Account operations-এর জন্য

---

#### `restoreSession(credential)`
```typescript
async function restoreSession(credential: P256Credential): Promise<void>
```
`localStorage` থেকে saved credential দিয়ে আগের session restore করে। Page reload-এ auto-called।

---

#### `handleRegister()`
```typescript
async function handleRegister(): Promise<void>
```
নতুন passkey wallet তৈরি।

```
1. toWebAuthnCredential({ mode: Register, username }) — browser passkey prompt
2. credential localStorage-এ save করো
3. toCircleSmartAccount() দিয়ে ERC-4337 smart account তৈরি করো
4. Phase 'ready' করো
```

---

#### `handleLogin()`
```typescript
async function handleLogin(): Promise<void>
```
আগের passkey দিয়ে login।

```
1. toWebAuthnCredential({ mode: Login }) — browser passkey prompt
2. credential localStorage-এ save করো
3. toCircleSmartAccount() দিয়ে account restore করো
4. Phase 'ready' করো
```

---

#### `handleLogout()`
```typescript
function handleLogout(): void
```
`localStorage` থেকে credential মুছে দেয়, account state clear করে।

---

#### `handleSendUsdc()`
```typescript
async function handleSendUsdc(): Promise<void>
```
Gasless USDC transfer।

```
1. Input validate করো (amount, address format)
2. BundlerClient তৈরি করো (ERC-4337)
3. encodeTransfer() দিয়ে calldata তৈরি করো
4. bundlerClient.sendUserOperation({ paymaster: true }) — Circle Gas Station pay করবে gas
5. waitForUserOperationReceipt() — confirmation অপেক্ষা
6. txHash দেখাও
```

**Gasless মানে:** User নিজে gas দেয় না — Circle Gas Station sponsor করে।

---

#### `copyAddress()`
Smart account address clipboard-এ copy করে।

---

## 6. UnifiedBalancePanel.tsx

`src/UnifiedBalancePanel.tsx` — Circle Unified Balance Kit। সব chain-এর USDC একসাথে দেখো।

**Key functions:**

| Function | কী করে |
|---|---|
| `loadBalances()` | `unifiedBalanceKit.getBalances()` call করে সব chain-এর USDC balance আনে |
| `handleDeposit(chain)` | `unifiedBalanceKit.depositFor()` — নির্দিষ্ট chain থেকে Gateway-তে deposit |

**Uses:** `@circle-fin/app-kit` (Unified Balance Kit)

---

## 7. OnrampPanel.tsx

`src/OnrampPanel.tsx` — Card / Apple Pay / Google Pay দিয়ে USDC কেনা।

`onramp.arc.io` hosted widget iframe-এ embed করা। Widget থেকে events:

| Event | মানে |
|---|---|
| `DEPOSIT_SUBMITTED` | Payment submitted |
| `DEPOSIT_SETTLED` | USDC wallet-এ পৌঁছেছে |

---

## 8. scripts/oracle-bot.ts

Server-side bot। Cron-এর মতো কাজ করে — প্রতি 30 মিনিটে factory-তে live rates push করে।

---

#### `fetchRates()`
```typescript
async function fetchRates(): Promise<Record<string, number>>
```
`open.er-api.com` থেকে USD forex rates আনে। Fail হলে `frankfurter.app` fallback।

---

#### `tick()`
```typescript
async function tick(): Promise<void>
```
**এক cycle-এর কাজ:**

```
1. fetchRates() — live rates আনো
2. Factory-তে registered currencies filter করো (unregistered skip)
3. Rate scale করো: on-chain rate = fxRate × 1,000,000 (6 decimal fixed-point)
4. walletClient.writeContract({ setRates(codes, rates) }) — batch update
5. Transaction confirm হওয়া পর্যন্ত অপেক্ষা করো
```

---

#### `pushRates()`
```typescript
async function pushRates(): Promise<void>
```
Bot শুরু করার entry point। প্রথমে একবার `tick()` call করে, তারপর `setInterval` দিয়ে repeat করে।

**Environment Variables:**

| Variable | Default | কাজ |
|---|---|---|
| `ORACLE_PRIVATE_KEY` | (required) | Oracle wallet-এর private key |
| `INTERVAL_SECONDS` | `1800` | কত সেকেন্ড পর পর push হবে |
| `DRY_RUN` | `false` | `true` করলে rate fetch করবে কিন্তু tx পাঠাবে না |

---

## 9. Smart Contracts

### XReserveFactory.sol
**Address:** `0x69c025a6d12262620a132d6fb482c72d521a5385` (Arc Testnet)

#### `createCurrency(code, name, symbol)` — `onlyOwner`
নতুন currency register করে। একটা নতুন `FxToken` ERC-20 deploy করে।  
উদাহরণ: `createCurrency("BDT", "Bangladeshi Taka", "bdtX")`

---

#### `setRate(code, rate)` — `onlyOracle`
একটা currency-র oracle rate set করে।  
`rate` = local currency units per 1 USD × 1,000,000  
উদাহরণ: BDT = 110 → `rate = 110_000_000`

---

#### `setRates(codes[], rates[])` — `onlyOracle`
একসাথে অনেক currency-র rate batch update। Oracle bot এটা ব্যবহার করে।

**Rate deviation guard:** নতুন rate যদি পুরনো rate-এর 50× বেশি বা কম হয় → `RateDeviationTooLarge` revert। Extreme rate manipulation ঠেকায়।

---

#### `mint(code, usdcAmount)` — public, pausable
USDC deposit করে fxToken mint করে।

```
Bootstrap (first mint):
  oracle rate validate করো (1h freshness check)
  fxOut = usdcAmount × rate / 1e6

Subsequent mints:
  fxOut = usdcAmount × totalSupply / usdcReserve
  (pro-rata — rate manipulation থেকে রক্ষা)
```

---

#### `redeem(code, fxAmount)` — public, NOT pausable
fxToken burn করে USDC ফেরত দেয়।

```
usdcOut = fxAmount × usdcReserve / totalSupply
```

**Redeem pause করা যায় না** — users সবসময় exit করতে পারবে।  
CEI pattern follow করে (state update → burn → transfer)।

---

#### `setPendingOracle(newOracle)` — `onlyOwner`
Oracle address 2-step change করে। Attack থেকে রক্ষা।

---

#### `acceptOracle()` — pending oracle wallet
নতুন oracle নিজে call করে accept করে।

---

#### `rescueERC20(token, to, amount)` — `onlyOwner`
Emergency ERC20 rescue। USDC হলে solvency check করে — backed supply-এর কম রেখে যাওয়া যাবে না।

---

#### `renounceOwnership()` — disabled
`RenounceDisabled` revert করে। Owner সবসময় থাকতে হবে।

---

### XReserve.sol (Legacy)
**Address:** `0xe7c046b205e7324c9ea567321bf93bcd7f157c25` (Arc Testnet)

Single-token xUSD — multi-currency factory-র আগের version।

| Function | কাজ |
|---|---|
| `mint(amount)` | USDC deposit → 1:1 xUSD mint (pausable) |
| `mintByReserve(to, amount)` | Reserve address-এর পক্ষে mint |
| `redeem(amount)` | xUSD burn → 1:1 USDC return (NOT pausable) |
| `setPendingReserve(addr)` | Reserve address 2-step change |
| `acceptReserve()` | New reserve accept করে |

---

### FxToken.sol
Factory-এর প্রতিটা `createCurrency()` call-এ deploy হওয়া minimal ERC-20।

| Function | কাজ |
|---|---|
| `mint(to, amount)` | `onlyOwner` (= factory) — token issue করে |
| `burn(from, amount)` | `onlyOwner` (= factory) — token destroy করে |
| `decimals()` | সবসময় `6` return করে (USDC-এর মতো) |

---

## Data Flow সারসংক্ষেপ

```
User USDC Wallet
    │
    │ approve(factory, amount)
    ▼
USDC Contract (0x3600…)
    │
    │ safeTransferFrom(user → factory)
    ▼
XReserveFactory (0x69c0…)
    │   usdcReserve[code] += amount
    │
    │ mint(user, fxAmount)
    ▼
FxToken ERC-20 (deployed per currency)
    │   user balance += fxAmount
    ▼
User Wallet (now holds bdtX / eurX / etc.)
```

**Redeem এর উল্টো পথ:**
```
User fxToken → Factory (burn) → USDC ফেরত → User
```

---

*এই doc `src/` ও `contracts/` source code থেকে সরাসরি তৈরি।*
