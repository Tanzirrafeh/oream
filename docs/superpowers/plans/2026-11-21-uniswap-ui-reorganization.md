# Uniswap-Style UI Reorganization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reorganize the xReserve user interface to match Uniswap's modern navigation architecture by eliminating the in-body 8-tab strip (`document.querySelector("#root > div > main > div.overflow-x-auto.-mx-1.px-1.pb-1")`), introducing a sleek Uniswap-style top header navbar with 4 streamlined hubs, creating a 2-column desktop Trade layout, and removing duplicate RPC hook calls.

**Architecture:** Navigation is moved out of the page body into a global header (`HeaderNav`) featuring brand identity, Uniswap-style pill links (`Trade`, `Portfolio`, `Transfer`, `Reserve`), network indicator, and wallet connection. The Trade view is restructured into a responsive 2-column desktop grid pairing the primary Mint/Redeem card with collateral intelligence and live forex feeds (`TradeIntelligencePanel`). User holdings and transfer utilities are organized into clean sub-tabbed hubs without layout shifts.

**Tech Stack:** React 18, TypeScript, Tailwind CSS, Wagmi v2, Viem v2, ConnectKit, Lucide React, Sonner.

**Spec:** `docs/superpowers/specs/2026-11-21-ui-reorganization-design.md`

## Global Constraints
- Do not modify smart contracts, ABIs, or RPC configurations.
- Preserve all existing contract interaction logic, allowance approvals, and transaction receipt explorer links.
- Retain the dark luxury fintech visual style (`var(--bg-gradient)`, `rgba(255,255,255,0.06)`, `backdrop-blur`, `#e8ff1f` accent).
- Completely remove the in-body tab strip (`#root > div > main > div.overflow-x-auto.-mx-1.px-1.pb-1`).
- Completely remove the 25 duplicate token read hooks in `PortfolioSection` from `App.tsx`.
- Must pass `npm run typecheck` (`tsc --noEmit`) and `npx vite build` with zero errors.

## Review Focus
1. **Navigation Responsiveness:** Ensure Uniswap header links remain accessible on small mobile screens without horizontal page overflow.
2. **Tab Switching State:** Switching between Trade, Portfolio, Transfer, and Reserve preserves the selected currency, input values, and wallet connection.
3. **Sub-Tab Navigation:** Sub-tabs inside Portfolio (Holdings, Balances, History) and Transfer (Bridge, Buy, Passkey) switch smoothly and render their respective panels without layout jumps.
4. **Desktop 2-Column Trade Grid:** Mint/Redeem card and Trade Intelligence panel align properly on desktop (`lg:grid lg:grid-cols-12`) and collapse to single-column stack on mobile.
5. **Zero Duplicate RPC Reads:** Verify that the 25 duplicate `balanceOf`/`totalSupply` hooks from `App.tsx` are fully eliminated while `PortfolioPanel` continues to fetch user data cleanly through `usePortfolioData`.

---

### Task 1: Create the Uniswap-Style Global Header (`HeaderNav.tsx`)

**Files:**
- Create: `src/components/HeaderNav.tsx`

**Interfaces:**
- Consumes:
  - `activeHub: 'trade' | 'portfolio' | 'transfer' | 'reserve'`
  - `onSelectHub: (hub: 'trade' | 'portfolio' | 'transfer' | 'reserve') => void`
  - Wagmi chain context and ConnectKit
- Produces:
  - `<HeaderNav activeHub={activeHub} onSelectHub={onSelectHub} />`

- [ ] **Step 1: Create `src/components/HeaderNav.tsx`**
  Implement the Uniswap-style top navigation bar:
  - Left: Logo icon (`DotMark`) + "xReserve" title + "Arc Testnet" subtitle.
  - Center: Uniswap navigation pill strip (`Trade`, `Portfolio`, `Transfer`, `Reserve`).
    - Active pill style: `bg-white/10 text-white font-semibold shadow-sm`
    - Inactive pill style: `text-zinc-400 hover:text-white hover:bg-white/5 transition-all`
  - Right: Network badge (`Arc Testnet` with status indicator dot) + `<ConnectKitButton />`.
  - Mobile bottom/inline responsive nav to ensure flawless access on phones.

- [ ] **Step 2: Typecheck Task 1**
  Run: `npm.cmd run typecheck`
  Expected: Clean pass with no TypeScript errors.

- [ ] **Step 3: Commit Task 1**
  ```bash
  git add src/components/HeaderNav.tsx
  git commit -m "feat(ui): add Uniswap-style global HeaderNav component"
  ```

---

### Task 2: Create Trade Intelligence Right Rail Component (`TradeIntelligencePanel.tsx`)

**Files:**
- Create: `src/components/TradeIntelligencePanel.tsx`

**Interfaces:**
- Consumes:
  - `currency: Currency` (currently selected currency)
  - `rates: Record<string, number>`
  - `ratesLoading: boolean`
  - `ratesError: string | null`
  - `ratesAt: Date | null`
  - `onRefreshRates: () => void`
  - `onSelectCurrency: (c: Currency) => void`
  - `fxSupply?: bigint`
  - `usdcReserve?: bigint`
  - `rateAgeSecs: number | null`
  - `rateFreshness: 'green' | 'yellow' | 'red' | 'none'`
- Produces:
  - `<TradeIntelligencePanel ... />`

- [ ] **Step 1: Create `src/components/TradeIntelligencePanel.tsx`**
  Implement the right rail of the desktop Trade layout:
  - Currency metrics card: Token supply, USDC reserve, backing solvency indicator, contract address with copy-to-clipboard action.
  - Live Forex Rates Feed: Searchable/filterable list of all 25 supported fiat currencies with their live rate against 1 USD, rate freshness timestamp, and manual refresh button.
  - Solvency guarantee card: Clear micro-explainer on how the pro-rata reserve mechanism protects user funds regardless of exchange rate volatility.

- [ ] **Step 2: Typecheck Task 2**
  Run: `npm.cmd run typecheck`
  Expected: Clean pass with no TypeScript errors.

- [ ] **Step 3: Commit Task 2**
  ```bash
  git add src/components/TradeIntelligencePanel.tsx
  git commit -m "feat(ui): add TradeIntelligencePanel for market stats and forex feed"
  ```

---

### Task 3: Refactor `App.tsx` Navigation & Layout to Uniswap Architecture

**Files:**
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `HeaderNav`, `TradeIntelligencePanel`, and existing panel components (`PortfolioPanel`, `UnifiedBalancePanel`, `HistoryPanel`, `BridgePanel`, `OnrampPanel`, `PasskeyPanel`, `DashboardPanel`).
- Produces: Cleaned, modular `App.tsx` with top-level hub routing and zero duplicate 25-hook reads.

- [ ] **Step 1: Remove redundant in-card tab bar and `PortfolioSection`**
  - Delete `document.querySelector("#root > div > main > div.overflow-x-auto.-mx-1.px-1.pb-1")` (the 8-tab pill strip in `<main>`).
  - Delete the entire `PortfolioSection` component (lines 197–634) and all its 25 duplicate `useReadContract` calls.
  - Clean up unused imports and state variables.

- [ ] **Step 2: Wire `activeHub` and Sub-Tab Navigation**
  - Add state: `activeHub: 'trade' | 'portfolio' | 'transfer' | 'reserve'` (defaults to `'trade'`).
  - Add sub-tab state for Portfolio: `portfolioTab: 'holdings' | 'balances' | 'history'`.
  - Add sub-tab state for Transfer: `transferTab: 'bridge' | 'onramp' | 'passkey'`.
  - Render `<HeaderNav activeHub={activeHub} onSelectHub={setActiveHub} />` at the top of the page.

- [ ] **Step 3: Implement the 2-Column Trade Grid**
  - Wrap the Trade hub in a responsive container (`max-w-6xl w-full`):
    - Left column (`lg:col-span-7` or centered `max-w-lg`): The polished Uniswap-style Mint/Redeem card with amount inputs, currency dropdown, output estimate, warnings, and CTA.
    - Right column (`lg:col-span-5`): `<TradeIntelligencePanel ... />`.

- [ ] **Step 4: Implement Sub-Tabbed Portfolio, Transfer, and Reserve Views**
  - In `activeHub === 'portfolio'`:
    - Render sleek Uniswap-styled sub-tabs: `Holdings (Bento)` | `Multi-Chain Balances` | `Activity History`.
    - Render `PortfolioPanel`, `UnifiedBalancePanel`, or `HistoryPanel` accordingly.
  - In `activeHub === 'transfer'`:
    - Render sleek Uniswap-styled sub-tabs: `Bridge USDC` | `Buy / Onramp` | `Smart Account`.
    - Render `BridgePanel`, `OnrampPanel`, or `PasskeyPanel` accordingly.
  - In `activeHub === 'reserve'`:
    - Render `DashboardPanel`.

- [ ] **Step 5: Verify Typecheck and Build**
  Run: `npm.cmd run typecheck && npx.cmd vite build`
  Expected: Both pass with zero errors.

- [ ] **Step 6: Commit Task 3**
  ```bash
  git add src/App.tsx
  git commit -m "feat(ui): integrate Uniswap navigation, 2-column trade view, and clean up duplicate reads"
  ```

---

### Task 4: Visual Polish, Theme Consistency & Verification

**Files:**
- Modify: `src/App.tsx`, `src/components/HeaderNav.tsx`, `src/components/TradeIntelligencePanel.tsx`

- [ ] **Step 1: Polish Glassmorphism & Hover States**
  - Verify consistent styling: `backdropFilter: 'blur(24px) saturate(180%)'`, border `rgba(255,255,255,0.12)`, font typography (`display`, `tabular-nums`), and glowing neon accent `#e8ff1f`.
  - Ensure all buttons have smooth transition states (`active:scale-[0.98]`, `hover:bg-white/10`).

- [ ] **Step 2: Run Verification Checks**
  - Run typecheck: `npm.cmd run typecheck`
  - Run production build: `npx.cmd vite build`
  - Verify that the local development server at `http://localhost:5173/` serves the new UI cleanly without runtime warnings or errors.

- [ ] **Step 3: Commit Task 4**
  ```bash
  git add .
  git commit -m "style(ui): polish glassmorphism, responsive transitions, and visual hierarchy"
  ```
