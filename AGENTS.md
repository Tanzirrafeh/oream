# Oream — Multi-Currency Stablecoin Mint

> Built with Arc Studio - money-powered apps in minutes

This is the **project memory** - what Arc Studio remembers about building this app (rebranded from xReserve to Oream). It helps future agents (or humans) understand and extend the project.

---

## What This App Does

Users deposit USDC on Arc Testnet and mint per-country stablecoins — bdtX (Bangladesh), eurX (Euro/Portugal), arsX (Argentina), sarX (Saudi Arabia), zwlX (Zimbabwe), ngnX (Nigeria), pkrX (Pakistan), and 18 more. Each currency gets its own FxToken ERC-20 deployed by XReserveFactory. Mint/redeem uses a share-based (pro-rata) model so the USDC pool backing each currency is always solvent regardless of rate changes. Live forex rates from open.er-api.com power the UI display.

## Deployed Contracts

| Contract | Address | Chain | Explorer |
|---|---|---|---|
| XReserveFactory | `0x69c025a6d12262620a132d6fb482c72d521a5385` | Arc Testnet | https://explorer.testnet.arc.io/address/0x69c025a6d12262620a132d6fb482c72d521a5385 |
| XReserve (xUSD, legacy) | `0xe7c046b205e7324c9ea567321bf93bcd7f157c25` | Arc Testnet | https://explorer.testnet.arc.io/address/0xe7c046b205e7324c9ea567321bf93bcd7f157c25 |

- USDC collateral: `0x3600000000000000000000000000000000000000` (Arc Testnet)
- Oracle/owner: `0x5B12Ce46C7194aD57d143bC22847224047b1Ef42` (platform deployer)
- FxTokens are deployed by the factory when `createCurrency` is called by the owner.

## Tech Stack

- Frontend: React 18, Vite, TypeScript, Tailwind CSS
- Web3: wagmi v2, viem v2, ConnectKit
- Contracts: Solidity 0.8.28 + Foundry. Sources in `contracts/`, unit tests in `contracts/test/*.t.sol`. Build with `bun run contracts:build` (`forge build`), test with `bun run contracts:test` (`forge test`).
- Wallet: injected (MetaMask, etc.)
- Chain: Arc Testnet (Chain ID: 5042002, imported from `viem/chains`)
- Token: USDC (6 decimals) (Address: 0x3600000000000000000000000000000000000000, Chain: Arc Testnet)
- Toasts: Sonner

## Key Files

- `src/App.tsx` - Main application logic
- `src/components/` - UI components
- `src/config.ts` - wagmi config (chains, connectors, transports)

## To Run

```bash
bun install
bun run dev
```
