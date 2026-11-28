# Transfer Hub Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the Transfer & Funding hub into a balanced 2-column layout on desktop, eliminating the empty black void by adding a contextual Transfer Intelligence Rail, embedding sleek segmented sub-tabs into the funding card, and refactoring the Bridge card with proper network badges, source balance, CCTP route visualizer, and unified fintech styling.

**Architecture:** The Transfer view in `App.tsx` is restructured into a responsive 12-column grid (`lg:grid lg:grid-cols-12 gap-6`). The left rail (`lg:col-span-7`) hosts the active funding widget (`BridgePanel`, `OnrampPanel`, or `PasskeyPanel`) with integrated sub-tabs. The right rail (`lg:col-span-5`) hosts `TransferIntelligencePanel`, providing contextual protocol guarantees, network latency matrices, testnet faucets, and bridge history.

**Tech Stack:** React 18, TypeScript, Tailwind CSS, Viem v2, Wagmi v2, Lucide React, Circle AppKit CCTP.

**Spec:** `docs/superpowers/specs/2026-11-23-transfer-hub-redesign.md`

## Global Constraints
- Do not modify underlying Circle AppKit or CCTP adapter logic.
- Retain the obsidian dark fintech theme (`rgba(255,255,255,0.06)`, `border-white/10`, `#E8FF1F` accent).
- Zero empty voids on desktop (`max-w-6xl` responsive container).
- Must pass `npm run typecheck` and `npx vite build` with zero errors.

## Review Focus
1. **Desktop 2-Column Balance:** Ensure the Transfer hub is balanced across both rails with zero awkward margins or pitch-black dead space.
2. **Sub-Tab Navigation:** Switching between Bridge, Buy/Onramp, and Passkey updates both the left funding card and the right intelligence rail contextually.
3. **Bridge UX & Visual Polish:** Chain selector features crisp vector icons, live source USDC balance, functional "Max" button, CCTP route preview, and `#E8FF1F` action CTA.
4. **Mobile Responsiveness:** 2-column grid collapses cleanly to a single stacked column on screens `< 1024px`.

---

### Task 1: Create `src/components/TransferIntelligencePanel.tsx`

**Files:**
- Create: `src/components/TransferIntelligencePanel.tsx`

**Interfaces:**
- Consumes:
  - `subTab: 'bridge' | 'onramp' | 'passkey'`
- Produces:
  - `<TransferIntelligencePanel subTab={subTab} />`

- [ ] **Step 1: Implement `TransferIntelligencePanel.tsx`**
  Build the right rail component rendering:
  - When `subTab === 'bridge'`:
    - Circle CCTP Protocol Guarantee (1:1 burn-and-mint native security, zero pool slippage).
    - Network Finality Matrix (Base Sepolia ~1m, Arbitrum Sepolia ~1m, Ethereum Sepolia ~12–15m).
    - Quick Faucet Directory (Circle USDC faucet, Sepolia ETH faucet, Arc Explorer).
    - Recent Bridge Activity section.
  - When `subTab === 'onramp'`:
    - Fiat Onramp details, supported payment methods (Credit Card, Debit, Apple Pay), and testnet sandbox instructions.
  - When `subTab === 'passkey'`:
    - Smart Account benefits (ERC-4337 Account Abstraction, biometrics security, gas sponsorship).

- [ ] **Step 2: Typecheck Task 1**
  Run: `npm.cmd run typecheck`
  Expected: Clean pass with no TypeScript errors.

- [ ] **Step 3: Commit Task 1**
  ```bash
  git add src/components/TransferIntelligencePanel.tsx
  git commit -m "feat(ui): add TransferIntelligencePanel with contextual network info"
  ```

---

### Task 2: Redesign `src/BridgePanel.tsx`

**Files:**
- Modify: `src/BridgePanel.tsx`

**Interfaces:**
- Consumes: Wagmi account/chain hooks, Circle AppKit, CCTP bridge methods.
- Produces: Polished `<BridgePanel />` widget with SVG network badges, source balance display, CCTP route visualizer, and `#E8FF1F` CTA button.

- [ ] **Step 1: Refactor `BridgePanel.tsx`**
  - Replace raw emoji network buttons with polished vector badge pills for Ethereum Sepolia, Base Sepolia, and Arbitrum Sepolia.
  - Add source chain USDC balance detection using `useReadContract` on the selected source chain with a clickable "Max" button.
  - Add interactive CCTP Route Visualizer:
    `[Source Chain] ── Circle CCTP ──▶ [Arc Testnet]` with latency badge (`~2–3 mins`).
  - Replace purple button with unified xReserve styling (`#E8FF1F` text-black font-semibold hover:scale-[1.01]).
  - Refine the 4-step progress tracker with glowing progress dots, explorer links, and success state.

- [ ] **Step 2: Typecheck Task 2**
  Run: `npm.cmd run typecheck`
  Expected: Clean pass with no TypeScript errors.

- [ ] **Step 3: Commit Task 2**
  ```bash
  git add src/BridgePanel.tsx
  git commit -m "feat(ui): redesign BridgePanel with vector chain badges, route visualizer, and unified styling"
  ```

---

### Task 3: Integrate 2-Column Grid in `src/App.tsx`

**Files:**
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `HeaderNav`, `TransferIntelligencePanel`, `BridgePanel`, `OnrampPanel`, `PasskeyPanel`.
- Produces: 2-column Transfer hub with card-integrated sub-tabs.

- [ ] **Step 1: Refactor the Transfer section in `src/App.tsx`**
  - Replace the current isolated left-aligned container with a responsive 12-column grid (`w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start`).
  - Move the segmented sub-tabs (`Bridge USDC` | `Buy / Onramp` | `Smart Account`) into the header of the left funding container (`lg:col-span-7`).
  - Mount `<TransferIntelligencePanel subTab={transferSubTab} />` in the right rail (`lg:col-span-5`).

- [ ] **Step 2: Typecheck and Build**
  Run: `npm.cmd run typecheck && npx.cmd vite build`
  Expected: Both exit with code 0.

- [ ] **Step 3: Commit Task 3**
  ```bash
  git add src/App.tsx
  git commit -m "feat(ui): integrate 2-column layout and embedded sub-tabs in Transfer hub"
  ```

---

### Task 4: Polish & Final Verification

**Files:**
- Modify: `src/components/TransferIntelligencePanel.tsx`, `src/BridgePanel.tsx`, `src/App.tsx`

- [ ] **Step 1: Visual Polish & Theme Alignment**
  - Verify consistent borders, card backgrounds, hover states, and typography.
  - Ensure zero horizontal overflow on mobile viewports.
  - Verify live hot module replacement on dev server `http://localhost:5173/`.

- [ ] **Step 2: Final Build & Typecheck**
  Run: `npm.cmd run typecheck && npx.cmd vite build`
  Expected: Both exit with code 0.

- [ ] **Step 3: Commit Task 4**
  ```bash
  git add .
  git commit -m "style(ui): final visual polish for Transfer hub redesign"
  ```
