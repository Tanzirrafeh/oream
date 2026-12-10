
\# UI Reorganization Design Document (Uniswap-Style Navigation)

**Date:** 2026-11-21  
**Project:** xReserve (Multi-Currency Stablecoin Mint on Arc Testnet)  
**Status:** Approved by User  

---

## 1. Intent & The Why

xReserve has grown into a rich multi-currency platform featuring 25+ fiat-pegged stablecoins (bdtX, eurX, arsX, etc.), cross-chain USDC bridging, fiat onramps, passkey smart accounts, multi-chain balances, and public reserve solvency analytics.

Currently, the navigation exists as an oversized, scrollable 8-button block directly above the card inside `<main>` (`#root > div > main > div.overflow-x-auto.-mx-1.px-1.pb-1`). This causes visual clutter, vertical space waste, and an outdated feel.

The user specifically requested: **make this navigation like Uniswap's UI**.

In Uniswap (app.uniswap.org):
- Navigation lives in the **top header navbar**, integrated with the logo and brand.
- Nav items are sleek inline links/pills (`Trade`, `Portfolio`, `Transfer`, `Reserve`) with subtle hover states and minimalist active indicators.
- The messy in-body tab bar (`#root > div > main > div.overflow-x-auto...`) is **completely eliminated**.
- The main workspace is dedicated entirely to the core application experience: a pristine swap/trade interface on Trade, or full-width analytical views on Portfolio/Reserve.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Uniswap-Style Top Navigation Header:**
  - Move the 4 primary hubs (`Trade`, `Portfolio`, `Transfer`, `Reserve`) into the global header navbar alongside the xReserve logo.
  - Delete the in-body horizontal scroll tab bar (`document.querySelector("#root > div > main > div.overflow-x-auto.-mx-1.px-1.pb-1")`).
  - Style nav items with Uniswap dark-mode aesthetics: sleek text, smooth hover highlights, rounded-full active pill background, and subtle transitions.
  - Responsive mobile navigation: sleek compact pill bar or mobile nav bar that looks integrated and modern.
- **2-Column Desktop Trade Experience:**
  - Left column: The focused Uniswap-style Mint/Redeem card with live conversion preview, price impact & rate freshness warnings, and transaction receipts.
  - Right column: Collateral intelligence & live forex rates feed (token supply, backing USDC reserve, solvency metrics, and 25-currency forex rates ticker).
- **Consolidated Account & Transfer Hubs:**
  - **Portfolio & Activity:** Unified sub-tabs for Holdings Bento (`PortfolioPanel`), Multi-Chain Balances (`UnifiedBalancePanel`), and Activity History (`HistoryPanel`).
  - **Transfer & Fund:** Unified sub-tabs for Cross-chain Bridge (`BridgePanel`), Fiat Onramp / Buy (`OnrampPanel`), and Smart Account (`PasskeyPanel`).
  - **Reserve Analytics:** Full-page reserve transparency dashboard (`DashboardPanel`).
- **Clean Up Redundant Reads & State:**
  - Remove the inline 25-hook `PortfolioSection` inside `App.tsx` (drastically reducing redundant RPC calls).

### Non-Goals
- Modifying smart contracts, ABIs, or RPC configurations.
- Altering wagmi/viem connection settings or ConnectKit functionality.
- Changing contract transaction logic or formulas.

### Anti-Goals
- Do not retain the clunky in-card tab list in `<main>`.
- Do not clutter the swap card with unrelated panels or lists.
- Do not break mobile layout or transaction notification toasts.

---

## 3. UI & Visual Architecture

### A. Uniswap-Style Global Header (`Header.tsx` or Header in `App.tsx`)
```
+---------------------------------------------------------------------------------------------------------+
| [● xReserve]   [ Trade ]  [ Portfolio ]  [ Transfer ]  [ Reserve ]           [● Arc Testnet]  [Connect Wallet] |
+---------------------------------------------------------------------------------------------------------+
```
- **Brand (Left):** DotMark icon + `xReserve` title.
- **Center Nav Links (Desktop):**
  - Sleek Uniswap-styled navigation pill container:
    - Active tab: `bg-white/10 text-white font-semibold px-3.5 py-1.5 rounded-full`
    - Inactive tab: `text-zinc-400 hover:text-white hover:bg-white/5 font-medium px-3.5 py-1.5 rounded-full transition-colors`
- **Actions (Right):**
  - Network badge: `Arc Testnet` with emerald status dot.
  - ConnectKit wallet button.
- **Mobile View:**
  - Header displays brand on left and wallet on right; a sleek floating bottom bar or compact header sub-bar renders the 4 Uniswap-style navigation items.

### B. Workspace Layouts

#### 1. Trade View (`trade`)
- Responsive grid container (`max-w-6xl`):
  - **Left Rail (`lg:col-span-7` or centered `max-w-md` on mobile):**
    - Uniswap-style Mint / Redeem selector (`Mint` | `Redeem` toggle).
    - Currency Selector card with flag, ticker, fiat conversion, and oracle freshness dot.
    - Amount input card with spectral strip, max balance button, and fiat estimate.
    - Centered swap/switch arrow.
    - "You receive" output estimate box.
    - Warnings (Large mint price impact, Oracle rate stale, Currency not registered).
    - Primary CTA button (Approve / Mint / Redeem / Switch Network / Connect Wallet).
    - Transaction receipt link pill.
  - **Right Rail (`lg:col-span-5`):**
    - Selected currency collateral stats (Circulating supply, USDC reserve, backing ratio).
    - Live forex rates ticker (all 25 currencies against USD, freshness age, manual refresh).
    - Solvency & safety callout explaining pro-rata backing.

#### 2. Portfolio View (`portfolio`)
- Sub-tab header (Uniswap-styled subtle pill tabs):
  - `Holdings & Bento` | `Multi-Chain Balances` | `Activity History`
- Dynamically renders `PortfolioPanel`, `UnifiedBalancePanel`, or `HistoryPanel`.

#### 3. Transfer View (`transfer`)
- Sub-tab header:
  - `Bridge USDC` | `Buy / Onramp` | `Smart Account`
- Dynamically renders `BridgePanel`, `OnrampPanel`, or `PasskeyPanel`.

#### 4. Reserve View (`reserve`)
- Full-width public transparency dashboard rendering `DashboardPanel`.

---

## 4. Implementation Steps
1. Create navigation state and Uniswap-style navbar components.
2. Remove the old in-body tab bar (`#root > div > main > div.overflow-x-auto.-mx-1.px-1.pb-1`) and the duplicate `PortfolioSection` from `App.tsx`.
3. Construct the 2-column Trade view with `TradeIntelligencePanel` (collateral stats + live forex feed).
4. Integrate the unified Portfolio, Transfer, and Reserve views with clean sub-tab navigation.
5. Verify build, TypeScript, and responsive layout.
