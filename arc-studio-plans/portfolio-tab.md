## Implementation Plan: xReserve Portfolio Tab

### Summary
A new Portfolio tab in xReserve showing the connected wallet's fxToken balances, per-currency allocation, per-pool USDC reserve data and mint/redeem history, all read live from Arc Testnet and rendered with the user-supplied Finance Bento dashboard component. Audience: xReserve token holders.

### Architecture
- Blockchain: Arc Testnet (chain ID 5042002). USDC ERC-20 0x3600000000000000000000000000000000000000 (6 decimals). XReserveFactory 0x69c025a6d12262620a132d6fb482c72d521a5385. No new contracts.
- Contract (read-only): XReserveFactory tokens(code), usdcReserve(code), rateUpdatedAt(code); FxToken balanceOf/totalSupply; Minted and Redeemed events. No writes.
- Frontend: user-supplied FinanceBento component (full code to be supplied before build), a data hook that maps on-chain data to FinanceBentoData, a wrapper panel with empty/loading/error states, and a new tab in App.tsx. Libraries: wagmi (useReadContracts batching), viem (getLogs), existing Tailwind/CSS.
- Wallet: ConnectKit (existing).

Data mapping (decided):
- Net-worth stream: cumulative USDC deposited per currency group (cost basis) from Minted/Redeemed events; final point uses live redeemable value.
- Allocation gauge: each currency's redeemable USDC value = balanceOf * usdcReserve / totalSupply.
- KPI tiles: total value, tokens held, total deposited, value vs deposited (USDC).
- Payments list: recent mint/redeem events.
- Cash flow: deposits vs withdrawals over time from events.
- Crypto candles, Stocks volume, Goals: no real source; decide after reading the full component (repurpose to pool-based real data or remove). No fake data.

Constraints:
- Fx token value follows the pool, not the forex rate, so "gain/loss" means redeemable USDC vs USDC deposited.
- Arc blocks are about 0.5s, so event scans are bounded (up to about 24h, chunked if the RPC limits getLogs range). The UI must state the window.
- Use only the 6-decimal ERC-20 interface for USDC; never mix with 18-decimal native values.

### Files to Create/Modify
1. src/FinanceBento.tsx: the user's component (once full code is provided), minimal lint-driven edits only.
2. src/currencies.ts: shared list of the 25 currencies (code, name, flag, ticker) plus factory/USDC constants; existing files are not refactored.
3. src/usePortfolioData.ts: hook that batch-reads token address, balance, supply and reserve for all 25 currencies, scans Minted/Redeemed events, and returns FinanceBentoData.
4. src/PortfolioPanel.tsx: wrapper with not-connected, loading, no-tokens and error states, plus refresh.
5. src/App.tsx: add 'portfolio' to TopTab, tab bar button, panel render, and a wider container for this tab only.
6. src/index.css: add Geist font loading only if not already present.
7. docs/function-reference.md and README.md: short description of the new tab.

### Build Sequence
1. Read the full component code supplied by the user; confirm the data shape, period/currency toggles and which card needs which data; finalize the mapping.
2. Create src/currencies.ts.
3. Test the RPC getLogs range limit; choose single-range or chunked parallel scan (max about 24h) and define the window label.
4. Write src/usePortfolioData.ts (balances, reserves, supply, groups, allocation, KPIs, event series).
5. Add src/FinanceBento.tsx; add targeted lint disables only if bun run check requires.
6. Write src/PortfolioPanel.tsx with all states.
7. Wire the tab into src/App.tsx with wider layout; verify the 8-tab bar scrolls on mobile.
8. Mint/redeem a small amount to confirm the data updates.
9. Run bun run check; update the two docs.

### Done When
- [ ] Portfolio tab appears in the tab bar and the other seven tabs behave as before.
- [ ] No wallet: connect prompt; no tokens: empty state; no crashes.
- [ ] Totals, allocation and per-currency reserve match on-chain values.
- [ ] Recent activity list and time-series come from real events, with the scan window shown in the UI.
- [ ] No sample or fabricated numbers anywhere.
- [ ] Layout is correct on desktop, tablet and mobile.
- [ ] bun run check passes with 0 errors.

## Ready to build?
