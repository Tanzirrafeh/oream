# xReserve: Project Resource Guide

Single reference for everything about this project: what it is, why it exists, how it is built, which Arc and Circle features it uses, what is verified, what is risky, and where to read more.

Built with [Arc Studio](https://studio.arc.io)

Companion docs in this repo: `README.md` (overview), `docs/function-reference.md` (function-by-function), `docs/security-review.md` (review results), `contracts/XReserve-design.md` (original design).

---

## 1. Snapshot

| Item | Value |
|---|---|
| Name | xReserve: multi-currency, USDC-backed country stablecoins |
| Network | Arc Testnet (chain ID `5042002`) |
| Collateral | USDC ERC-20 interface `0x3600000000000000000000000000000000000000` (6 decimals) |
| Main contract | `XReserveFactory` `0x69c025a6d12262620a132d6fb482c72d521a5385` |
| Legacy contract | `XReserve` (xUSD) `0xe7c046b205e7324c9ea567321bf93bcd7f157c25` |
| Per-currency token | `FxToken` (ERC-20, 6 decimals), deployed by the factory via `createCurrency` |
| Owner and oracle | `0x5B12Ce46C7194aD57d143bC22847224047b1Ef42` (shared platform deployer, testnet only) |
| Currencies in UI | 25 (BDT, EUR, GBP, INR, JPY, ARS, SAR, ZWL, NGN, PKR, CAD, AUD, CHF, BRL, CNY, MXN, AED, ZAR, KRW, TRY, SGD, IDR, PHP, SEK, THB) |
| Frontend | React 18, Vite, TypeScript, Tailwind, wagmi v2, viem v2, ConnectKit |
| Contracts | Solidity 0.8.28, Foundry, OpenZeppelin 5.1.0 |
| Status | Testnet demo. Not audited by a third party. Do not use real funds. |

Important: the shared platform deployer wallet is a testnet wallet used by every Arc Studio user. For any serious deployment, use your own owner and oracle keys.

---

## 2. Why this project exists

- Most onchain "stablecoins" are USD-denominated. People who earn and spend in BDT, NGN, ARS, PKR, TRY and similar currencies still carry FX risk on every dollar they hold.
- Arc is built for stablecoin-native finance (USDC as gas, sub-second finality), so it is a natural place to experiment with many local-currency tokens that all settle against one dollar reserve.
- The project shows how a factory can issue one ERC-20 per currency while keeping every token fully collateralized by USDC and always redeemable.

### What it serves

- A working reference for per-currency, USDC-backed tokens on Arc.
- A demo of how Arc and Circle products fit together in one app: Arc Testnet, CCTP bridging, Modular Wallets with passkeys, Unified Balance, Onramp, and the xReserve concept.
- A starting point for builders who want local-currency units for payments, remittance, savings, or DAO treasuries.

### Who would use it

| User | Use |
|---|---|
| Developers on Arc | Reference factory pattern, pro-rata reserve accounting, oracle bot, passkey UX |
| Users in non-USD economies | Hold a token labelled in their local currency, backed by USDC |
| Freelancers and remitters | Receive USDC, hold or redeem as needed |
| DAOs and treasuries | Split a USDC treasury into currency-labelled buckets |
| Auditors and students | Study the reserve model, review notes, and tests |

---

## 3. Architecture

```
Browser (React + wagmi + viem)
  |-- Mint / Redeem ----------> XReserveFactory --creates--> FxToken (one per currency)
  |-- Reserve dashboard ------> reads factory + token state (no wallet needed)
  |-- History ----------------> getLogs(Minted, Redeemed)
  |-- Bridge -----------------> Circle App Kit (CCTP) -> USDC arrives on Arc Testnet
  |-- Passkey ----------------> Circle Modular Wallets (ERC-4337 smart account, gasless)
  |-- Balance ----------------> Circle Unified Balance (multi-chain USDC view and deposit)
  |-- Buy --------------------> fiat onramp panel (see known issues)

Oracle bot (scripts/oracle-bot.ts, bun)
  forex API -> setRates(codes, rates) -> XReserveFactory
```

### Mint and redeem model (pro-rata shares)

- First mint of a currency (bootstrap): `fxOut = usdcIn * rate / 1e6`, using the oracle rate, which must be fresh (under 1 hour).
- Later mints: `fxOut = usdcIn * totalSupply / usdcReserve[code]`. The oracle rate is not used.
- Redeem: `usdcOut = fxIn * usdcReserve[code] / totalSupply`.
- Every currency has its own isolated USDC pool, so a problem in one currency cannot drain another.

Why this model: pricing every mint at the live oracle rate lets a rate move dilute or drain existing holders (found in an earlier review round). Pro-rata shares keep each pool solvent by construction.

Trade-off (read this): after the first mint, a token's USDC value per unit follows the pool, not the live forex rate. See section 9.

---

## 4. Contracts reference

### XReserveFactory (`contracts/XReserveFactory.sol`)

| Function | Caller | Purpose |
|---|---|---|
| `createCurrency(code, name, symbol)` | owner | Deploy a new FxToken and register the code |
| `setRate(code, rate)` / `setRates(codes, rates)` | oracle | Push FX rate (fiat per USD, scaled 1e6). Reverts if the change is more than 50x either way |
| `mint(code, usdcAmount)` | anyone | Deposit USDC, receive FxToken. Needs prior USDC approval. Pausable |
| `redeem(code, fxAmount)` | anyone | Burn FxToken, receive pro-rata USDC. Never pausable |
| `pause()` / `unpause()` | owner | Stops mint only |
| `setPendingOracle(addr)` / `acceptOracle()` | owner / new oracle | Two-step oracle handover |
| `rescueERC20(token, to, amount)` | owner | Recover stray tokens. For USDC it reverts if it would break backing |
| `renounceOwnership()` | none | Disabled (always reverts) |
| Views | anyone | `tokens`, `rates`, `rateUpdatedAt`, `usdcReserve`, `getCurrencyCodes`, `oracle`, `usdc` |

Events: `CurrencyCreated`, `RateUpdated`, `Minted`, `Redeemed`, `OracleSet`, `OraclePending`.

### FxToken (`contracts/FxToken.sol`)

Minimal ERC-20, 6 decimals. The factory is the owner and the only minter and burner.

### XReserve (`contracts/XReserve.sol`)

Original single-token xUSD. Strict 1:1 with USDC, immutable USDC address, redeem never pausable. Kept as a legacy deployment.

### Tests and checks

- Foundry unit tests: `contracts/test/XReserve.t.sol`, `contracts/test/XReserveFactory.t.sol`.
- Invariant and fuzz runs and static analysis results: `docs/security-review.md`.
- Compiler settings: `solc 0.8.28`, optimizer 200 runs, `evm_version = "paris"` in `foundry.toml`.

---

## 5. Frontend module map

| File | Role |
|---|---|
| `src/App.tsx` | Mint/redeem tab, currency picker, forex hook, portfolio, price impact warning, freshness dot |
| `src/DashboardPanel.tsx` | Public reserve health view (total USDC held, per-currency reserve, supply, rate age) |
| `src/HistoryPanel.tsx` | Wallet's Minted and Redeemed events with ArcScan links |
| `src/BridgePanel.tsx` | CCTP bridge into Arc Testnet via Circle App Kit |
| `src/PasskeyPanel.tsx` | Passkey wallet: register, login, gasless USDC send |
| `src/UnifiedBalancePanel.tsx` | Cross-chain USDC balances and Gateway deposit |
| `src/OnrampPanel.tsx` | Fiat onramp panel |
| `src/config.ts` | wagmi config, Modular Wallets client key and URL |
| `src/onchain-facts.ts`, `onchain-money.ts`, `onchain-wait.ts` | Generated by Arc Studio: chain facts, USDC money helpers, transaction wait helpers. Do not edit |
| `scripts/oracle-bot.ts` | Pushes forex rates to the factory on a timer |

---

## 6. Arc features used and Arc reference

### What the app uses from Arc

| Arc feature | How it is used |
|---|---|
| USDC as native gas | Users pay gas in USDC; no second token to acquire |
| USDC ERC-20 interface (6 decimals) | All app math, approvals, balances, and collateral use this interface only |
| Sub-second deterministic finality | Mint and redeem confirm quickly; no multi-block waiting UI |
| Stable fee design | Predictable cost per transaction; the oracle bot can run on a schedule without fee spikes |
| EVM compatibility | Standard Solidity, Foundry, viem, wagmi, OpenZeppelin work unchanged |
| CCTP domain 26 | Arc is a CCTP destination for the Bridge tab |
| Circle Faucet | Testnet USDC for trying the app |

### Arc network facts

| Fact | Testnet | Mainnet |
|---|---|---|
| Chain ID | 5042002 | 5042 |
| RPC | `https://rpc.testnet.arc.io` | `https://rpc.mainnet.arc.io` |
| Explorer | `https://explorer.testnet.arc.io` | `https://explorer.arc.io` |
| USDC (ERC-20 view) | `0x3600000000000000000000000000000000000000` | same address |
| EURC | `0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a` | `0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1` |
| CCTP domain | 26 | 26 |

### Arc rules that matter for this project

- Native USDC has 18 decimals; the ERC-20 view has 6. They are one balance, not two assets. This app never reads the native balance for money math, and never sums the two.
- Gas floor: the mempool expects `maxFeePerGas` of at least 20 Gwei. Wallet libraries normally handle this; custom scripts must not hardcode a lower value.
- Value transfers to the zero address revert on Arc.
- `PREVRANDAO` returns 0, so do not use it for randomness.
- Arc targets the Osaka EVM baseline. This project compiles with `paris`, which is a conservative, compatible target. Moving to a newer EVM version is optional.
- Local `anvil` does not reproduce Arc behavior. Use Arc Foundry's `arc-anvil` for local simulation.

### Arc documentation links

- Docs index: https://docs.arc.io/llms.txt
- Connect to Arc: https://docs.arc.io/arc/references/connect-to-arc.md
- RPC endpoints: https://docs.arc.io/arc/references/rpc-endpoints.md
- Contract addresses: https://docs.arc.io/arc/references/contract-addresses.md
- EVM differences: https://docs.arc.io/arc/references/evm-differences.md
- Gas and fees: https://docs.arc.io/arc/references/gas-and-fees.md
- Stablecoin native model: https://docs.arc.io/arc/concepts/stablecoin-native-model.md
- Stable fee design: https://docs.arc.io/arc/concepts/stable-fee-design.md
- Deterministic finality: https://docs.arc.io/arc/concepts/deterministic-finality.md
- USDC system events: https://docs.arc.io/arc/references/usdc-system-events.md
- Porting contracts to Arc: https://docs.arc.io/arc/tutorials/porting-contracts-to-arc.md
- Deploy on Arc: https://docs.arc.io/arc/tutorials/deploy-on-arc.md
- Install Arc Foundry: https://docs.arc.io/arc/tutorials/install-arc-foundry.md
- Sample apps: https://docs.arc.io/arc/references/sample-applications.md
- Faucet: https://faucet.circle.com

---

## 7. Circle products used and Circle reference

| Circle product | Where in the app | Notes |
|---|---|---|
| USDC | Collateral for every FxToken | https://developers.circle.com/stablecoins/what-is-usdc.md |
| CCTP (via App Kit, Bridge) | Bridge tab: Ethereum Sepolia, Base Sepolia, Arbitrum Sepolia to Arc Testnet | https://developers.circle.com/cctp.md |
| App Kit and Viem adapter | `BridgePanel`, `UnifiedBalancePanel` | Packages `@circle-fin/app-kit`, `@circle-fin/adapter-viem-v2` |
| Modular Wallets | Passkey tab: WebAuthn passkey, ERC-4337 smart account, sponsored gas | https://developers.circle.com/wallets/modular.md |
| Gas Station | Sponsors gas for passkey wallet sends | https://developers.circle.com/wallets/gas-station.md |
| Unified Balance and Gateway | Balance tab | https://developers.circle.com/gateway/quickstarts/unified-balance-evm.md |
| Onramp | Buy tab (see known issues) | Check Circle's current Onramp docs for access |
| xReserve (concept) | Inspiration for USDC-backed tokens | https://developers.circle.com/xreserve.md |
| Circle Faucet | Testnet funding | https://faucet.circle.com |

### Important: this project is not Circle's xReserve product

Circle's xReserve is infrastructure where Circle-deployed contracts hold USDC on a source chain (such as Arc or Ethereum) and attestation services let other blockchains mint USDC-backed stablecoins 1:1. This project is an independent, simpler, single-chain contract that borrows the "USDC-backed token" idea. It has no Circle attestation service and no cross-chain minting. The name is shared for inspiration only.

### Circle documentation links

- Docs index: https://developers.circle.com/llms.txt
- How xReserve works: https://developers.circle.com/xreserve/concepts/how-xreserve-works.md
- xReserve technical guide: https://developers.circle.com/xreserve/concepts/technical-guide.md
- USDC-backed stablecoin specification: https://developers.circle.com/xreserve/concepts/usdc-backed-stablecoin-specification.md
- CCTP supported chains and domains: https://developers.circle.com/cctp/concepts/supported-chains-and-domains.md
- CCTP finality: https://developers.circle.com/cctp/concepts/finality-and-block-confirmations.md
- Transfer USDC from Ethereum to Arc: https://developers.circle.com/cctp/quickstarts/transfer-usdc-ethereum-to-arc.md
- Modular wallets, create one: https://developers.circle.com/wallets/modular/create-a-modular-wallet.md
- Passkey recovery: https://developers.circle.com/wallets/modular/set-up-passkey-recovery.md
- Gasless transaction: https://developers.circle.com/wallets/gas-station/send-a-gasless-transaction.md
- Paymaster (pay gas in USDC): https://developers.circle.com/paymaster.md
- USDC contract addresses: https://developers.circle.com/stablecoins/usdc-contract-addresses.md
- Circle skills and MCP: https://developers.circle.com/ai/skills.md, https://developers.circle.com/ai/mcp.md

### Passkey setup (Circle Console)

Passkeys are bound to a domain. In Circle Console:
1. Create a Client Key and set its Allowed Domain to the exact host where the app runs.
2. In Wallets, Modular Wallets, Configurator, Passkeys, set the same Domain Name.
3. Put the key in `VITE_CLIENT_KEY` in `.env`, then restart the dev server.
A different host (for example after deploying) needs its own domain entry.

---

## 8. Data sources and operations

### Forex rates

- Primary: `https://open.er-api.com/v6/latest/USD`. Fallback: `https://api.frankfurter.app/latest?from=USD`.
- Frontend caches for 5 minutes. The oracle bot fetches every 30 minutes by default.
- Rates are fiat units per 1 USD; on-chain they are stored multiplied by 1e6.

### Operator runbook (first-time setup)

Nothing works for users until the owner registers currencies and the oracle pushes rates.
1. Owner calls `createCurrency("BDT", "Bangladeshi Taka X", "bdtX")` for each code in the UI list.
2. Oracle runs `bun run oracle:bot` (needs `ORACLE_PRIVATE_KEY` for the oracle wallet). Use `DRY_RUN=true` first to check output.
3. Keep the bot running. If rates are older than 1 hour, the first mint of a currency reverts.
4. Verify in the Reserve tab: each registered currency shows a green dot.

### Environment variables

| Name | Purpose | Required |
|---|---|---|
| `VITE_CLIENT_KEY` | Circle Modular Wallets client key (Passkey tab) | Only for Passkey |
| `VITE_CLIENT_URL` | Modular Wallets endpoint | Optional, has default |
| `ORACLE_PRIVATE_KEY` | Oracle wallet key, used only by the bot | Only for the bot |
| `INTERVAL_SECONDS` | Bot interval, default 1800 | Optional |
| `DRY_RUN` | `true` skips sending transactions | Optional |
| `RPC_PROXY_*` | Provisioned by Arc Studio; optional elsewhere | Optional |

Never commit `.env` or put private keys in chat.

### Commands

```bash
bun install
bun run dev              # app on port 5173
bun run check            # lint + typecheck
bun run contracts:build  # forge build
bun run contracts:test   # forge test
bun run oracle:bot       # rate-push bot
```

---

## 9. Known issues, risks, and honest limitations

| # | Issue | Impact | Suggested direction |
|---|---|---|---|
| 1 | Tokens do not track forex after bootstrap. Only the first mint uses the oracle rate; later value follows the pool | A "bdtX" is a USDC-backed share token, not a guaranteed BDT-pegged price. This is the main product limitation | Add a rate-aware design with explicit risk handling, or label tokens as pool shares |
| 2 | Centralized oracle and owner | One key controls rates and currency creation; a compromised oracle can only push rates within the 50x guard, but it still affects bootstrap pricing | Multisig owner, multiple oracle sources, timelock |
| 3 | History tab only scans the last 10,000 blocks | Arc blocks are about 0.5 seconds, so that is only about 80 minutes of history | Paginated log scan, an indexer, or store a start block |
| 4 | Buy tab uses an unverified onramp URL (`https://onramp.arc.io` in `OnrampPanel.tsx`) | The widget may not load; the official Onramp Kit access may be gated | Confirm current Circle Onramp access and replace with the official integration |
| 5 | Oracle bot RPC was wrong earlier and is now fixed to `https://rpc.testnet.arc.io`; the bot has not been run live in this project | Untested against the live factory | Run with `DRY_RUN=true`, then a live run, and confirm `RateUpdated` events |
| 6 | Currencies and rates may not be set on the deployed factory | Mint shows "not registered" or reverts as stale | Follow the operator runbook in section 8 |
| 7 | Some currencies are unusual (ZWL especially) and forex APIs may return missing or unreliable values | Bot skips codes without a rate | Review the list before production |
| 8 | Passkey tab needs a Console Client Key and a matching domain | Disabled without it; breaks if the host changes | Section 7 setup |
| 9 | Bridge and Balance panels use type-cast workarounds around SDK chain types | Could break on SDK upgrades | Pin versions, replace casts with typed identifiers |
| 10 | Shared testnet deployer wallet is owner and oracle | Not suitable for any real deployment | Redeploy with your own keys |
| 11 | Rounding dust: tiny USDC amounts can be left in a pool after full redemption | Negligible, but affects exact accounting | Document or sweep rules |
| 12 | Pause stops mint only; the owner can still change oracle and create currencies | Expected, but users should know | Governance and docs |
| 13 | No third-party audit | Internal review only | Independent audit before any mainnet use |
| 14 | Regulatory: issuing currency-labelled tokens may trigger local rules | Legal risk outside the testnet demo | Get legal advice before real users |

### Upcoming issues to watch

- SDK changes in `@circle-fin/app-kit`, `@circle-fin/modular-wallets-core`, wagmi, and viem (major version bumps).
- Arc mainnet differences: mainnet is chain ID 5042 and the platform deployer cannot deploy there. You must deploy with your own wallet.
- Oracle uptime: a stopped bot blocks first mints after one hour.
- Forex API rate limits or outages (a fallback exists, but both can fail).

---

## 10. Roadmap

Near term
- Admin panel (owner-only) to register currencies and push rates from the UI.
- Pagination or indexer for History.
- Verified onramp integration.
- Rate-aware pricing design review (issue 1).
- Run and monitor the oracle bot; add health alerts.

Medium term
- Multisig owner and multiple oracle feeds with median or deviation checks.
- Multi-currency mint in one flow (split one USDC deposit across currencies).
- Paymaster option so passkey users can pay gas in USDC, and more Modular Wallets features (batching, recovery key).
- EURC integration for a native euro path, and contract verification on the explorer.
- Third-party audit.

Long term
- Mainnet deployment by the project owner after audit, with the mainnet disclaimer: mainnet transactions use real funds and are irreversible; review and deploy outside Arc Studio.
- Cross-chain reach via CCTP and Gateway, payments and merchant flows, FX swaps with Arc's StableFX where available.
- Evaluate Circle's real xReserve for cross-chain USDC-backed tokens if it fits.

---

## 11. Verification status

Checked in this project
- Contract logic read directly from source (`contracts/*.sol`).
- Network, RPC, explorer, CCTP domain, and USDC and EURC addresses match `src/onchain-facts.ts` and the current Arc docs.
- Lint and typecheck pass (`bun run check`). Contract unit tests, invariants, and static analysis passed as recorded in `docs/security-review.md`.

Not verified
- Live behavior of the oracle bot against the deployed factory.
- The Buy tab's external URL.
- Passkey flow end to end (requires your Client Key and domain).
- Anything about mainnet.

---

## 12. Glossary

- **FxToken**: per-currency ERC-20 minted against USDC.
- **Pro-rata share**: your claim equals your fraction of the token supply times that currency's USDC pool.
- **Oracle**: the address allowed to push FX rates.
- **Bootstrap mint**: the first mint of a currency, priced from the oracle rate.
- **CCTP**: Circle's Cross-Chain Transfer Protocol (burn on source, mint on destination).
- **Modular Wallet / MSCA**: a Circle smart contract account controlled by a passkey (ERC-4337).
- **Gas Station**: Circle service that sponsors gas for supported wallet transactions.
- **Unified Balance / Gateway**: a USDC balance usable across several chains.
- **Native vs ERC-20 USDC on Arc**: same balance, 18 vs 6 decimals.

---

## 13. External references

- EIP-20 (ERC-20): https://eips.ethereum.org/EIPS/eip-20
- EIP-4337 (account abstraction): https://eips.ethereum.org/EIPS/eip-4337
- EIP-1559 (fee market): https://eips.ethereum.org/EIPS/eip-1559
- EIP-7708 (native transfer logs, used by Arc): https://eips.ethereum.org/EIPS/eip-7708
- OpenZeppelin Contracts: https://docs.openzeppelin.com/contracts
- Foundry book: https://book.getfoundry.sh
- viem: https://viem.sh, wagmi: https://wagmi.sh, ConnectKit: https://docs.family.co/connectkit
- WebAuthn guide: https://webauthn.guide
- Forex data: https://open.er-api.com, https://www.frankfurter.app
