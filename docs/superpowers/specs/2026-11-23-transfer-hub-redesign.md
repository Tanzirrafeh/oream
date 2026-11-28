# Transfer & Funding Hub Redesign Specification

**Date:** 2026-11-23  
**Project:** xReserve (Arc Testnet)  
**Status:** Approved & Finalized  

---

## 1. Intent & The Why

In the current UI, opening the **Transfer** hub displays an unbalanced, sparse screen where over 50% of the desktop viewport is empty black void (as highlighted in user feedback). The sub-tabs float detached on the far left, the Bridge card uses discordant colors (purple gradient CTA, yellow buttons, raw emoji icons), and lacks key Web3 bridge feedback: source token balance, Max button, CCTP route visualizer, and estimated completion times.

This redesign transforms the Transfer hub into a cohesive, high-density Web3 bridge and funding center matching the modern, 2-column aesthetic already established on the Trade hub.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **2-Column Responsive Layout for Transfer Hub:**
  - **Left Rail (`lg:col-span-7`):** The primary funding action widget (Cross-Chain Bridge, Buy/Onramp, or Passkey Smart Account).
  - **Right Rail (`lg:col-span-5`):** A dedicated **Transfer Intelligence Rail** that provides contextual intelligence matching the active sub-tab (CCTP protocol status and faucet resources for Bridge; onramp guide for Buy; smart account security and session key facts for Passkey).
- **Integrated Sub-Tab Navigation:**
  - Embed the sub-tabs (`Bridge USDC`, `Buy / Onramp`, `Smart Account`) directly within the header of the left funding container as a sleek Uniswap-style segmented control.
- **Refined Bridge Card UX (`BridgePanel.tsx`):**
  - Modern chain selector with SVG/crypto network badges (Ethereum Sepolia, Base Sepolia, Arbitrum Sepolia).
  - Source chain balance display with one-click "Max" autofill.
  - Interactive CCTP Route Visualizer: `[Source Chain] ── Circle CCTP ──▶ [Arc Testnet]` with latency tag (`~2–3 mins`).
  - Cohesive design system: replace rogue purple gradients with the unified obsidian frosted glass and `#E8FF1F` / `#7ce3a4` neon fintech accents.
  - Polished 4-step progress tracker (`Approve` $\rightarrow$ `Burn` $\rightarrow$ `Attestation` $\rightarrow$ `Mint`) with live spinner, transaction hash links, and success states.
- **Desktop & Mobile Responsiveness:**
  - Full desktop balance (`max-w-6xl`) with zero dead space; collapses cleanly to a single-column stack on tablets and mobile devices.

### Non-Goals
- Modifying underlying Circle AppKit / CCTP adapter functionality (`@circle-fin/app-kit`, `@circle-fin/adapter-viem-v2`).
- Changing smart contract ABIs, addresses, or chain RPCs.
- Adding heavyweight external multi-chain indexing APIs (local/client receipts via `localStorage` are used).

### Anti-Goals
- Do not leave empty voids on wide desktop screens.
- Do not introduce conflicting color accents (e.g. purple vs lime vs blue).
- Do not hide transaction steps or error feedback.

---

## 3. Builder Rulings & Architecture Details

1. **Bridge Activity Log (Builder Call):**
   - Stored in browser `localStorage` (`xreserve_bridge_history`) for transactions initiated in this client session, combined with live in-flight state from `BridgePanel`. Avoids fragile multi-chain indexing dependencies while giving immediate user feedback.
2. **Contextual Right Rail Across Sub-Tabs (Builder Call):**
   - The 2-column layout remains consistent across all 3 Transfer sub-tabs:
     - When `transferSubTab === 'bridge'`: Displays CCTP Protocol Guarantees, Chain Latency Matrix, and Testnet Faucet links.
     - When `transferSubTab === 'onramp'`: Displays Fiat Onramp Limits, Supported Payment Rails (Card, Bank, Apple Pay), and Faucet guidance.
     - When `transferSubTab === 'passkey'`: Displays Smart Account Architecture, ERC-4337 Account Abstraction benefits, and Session Key Security details.
   - This ensures the desktop layout remains balanced without any empty black void regardless of the active sub-tab.
3. **Route Finality Matrix (Builder Call):**
   - Uses standard CCTP operational benchmarks (Base: ~1 min, Arbitrum: ~1 min, Ethereum: ~12–15 mins) with operational status indicators, avoiding RPC rate limiting.

---

## 4. Component Structure

### A. Transfer Hub Layout
- Responsive container (`max-w-6xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start`).
- Left Column (`lg:col-span-7`):
  - Card with embedded segmented sub-tabs (`Bridge USDC` | `Buy / Onramp` | `Smart Account`).
  - Mounts `BridgePanel`, `OnrampPanel`, or `PasskeyPanel`.
- Right Column (`lg:col-span-5`):
  - `<TransferIntelligencePanel subTab={transferSubTab} />`.

### B. `BridgePanel.tsx` Redesign
- Custom network pill buttons with crypto icons.
- Source chain balance query and `Max` button.
- Route preview strip with CCTP badge.
- Primary CTA button styled with the app's `#E8FF1F` accent.
- Redesigned step tracker card with status indicators and explorer links.
