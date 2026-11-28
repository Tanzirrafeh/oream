# XReserve (xUSD) — Smart Contract Design Doc

**Status:** Draft  
**Authors:** Arc Studio  
**Target chain:** Arc Testnet (chain ID 5042002)  
**Language/Toolchain:** Solidity 0.8.x, Foundry (forge)  
**Review checklist:** [ ] Design [ ] Security [ ] Ops

---

## 1. Action Items (living)

_Empty — fill after review rounds._

---

## 2. Goals / Non-Goals

**Goals:**
- Deploy a USD-pegged ERC-20 token called **xUSD** on Arc Testnet.
- Allow a privileged **xReserve** (deployer-controlled) to mint xUSD freely to any address.
- Allow any user to mint xUSD by depositing collateral USDC at a 1:1 ratio.
- Allow any xUSD holder to redeem xUSD for USDC at 1:1 (burn xUSD, receive USDC).
- Admin can pause all mint/redeem operations.
- Admin can update the reserve address (two-step pending/accept pattern).

**Non-Goals:**
- No algorithmic or partial-reserve backing — all user-minted xUSD is fully backed by USDC in the contract.
- No oracle integration; collateralization ratio is fixed at 1:1.
- No cross-chain functionality in v1.
- No upgradeable proxy — contract is immutable; migration is via new deployment.
- No fee mechanism in v1.

---

## 3. Requirements

**Functional:**
1. `mintByReserve(address to, uint256 amount)` — callable only by the reserve address; mints xUSD without requiring USDC deposit.
2. `mint(uint256 amount)` — callable by anyone; pulls `amount` USDC from caller, mints equal xUSD to caller.
3. `redeem(uint256 amount)` — callable by xUSD holder; burns `amount` xUSD, transfers equal USDC to caller.
4. `pause()` / `unpause()` — admin only; halts mint/redeem when paused.
5. `setPendingReserve(address)` / `acceptReserve()` — two-step reserve transfer.
6. `rescueERC20(address token, address to, uint256 amount)` — admin-only recovery of accidentally sent tokens (excluding USDC used as backing, subject to solvency invariant).

**Security requirements (testable assertions):**
- No path lets a non-reserve address call `mintByReserve`.
- No path lets a caller redeem more USDC than the contract holds.
- No path creates xUSD supply unbacked by USDC (excluding reserve-minted xUSD, which is intentional admin action).
- Reserve address can never be set to `address(0)`.
- Paused state blocks both `mint` and `redeem` but not view functions.
- `rescueERC20` cannot remove USDC that backs user-minted supply (invariant: `usdc.balanceOf(address(this)) >= reserveMintedSupply == 0` — reserve-minted xUSD is unbacked by design, so the rescue guard only checks that remaining USDC ≥ (totalSupply - reserveMintedSupply)).

---

## 4. Terminology & Actors

| Term | Definition |
|---|---|
| xUSD | The ERC-20 stablecoin this contract mints |
| Reserve | Privileged address that can mint xUSD without depositing collateral |
| Collateral | USDC deposited by users to back their xUSD |
| Backed supply | `totalSupply - reserveMintedSupply` — portion of xUSD backed 1:1 by USDC |
| reserveMintedSupply | Running total of xUSD minted via `mintByReserve` (i.e. unbacked by USDC in contract) |

| Actor | On/Off-chain | Trust | Permissions |
|---|---|---|---|
| Admin (deployer) | Off-chain | Trusted | Pause, unpause, set reserve (two-step), rescue tokens |
| Reserve | Off-chain (initially = Admin) | Trusted | `mintByReserve` only |
| User | Off-chain | Untrusted | `mint` (deposit USDC), `redeem` (burn xUSD) |
| xUSD token itself | On-chain | Trusted | ERC-20 standard transfer/approve |

---

## 5. Language / Runtime

- Solidity `^0.8.20`, locked to forge `solc_version = "0.8.28"` (sandbox default).
- EVM hardfork: Paris (Arc Testnet) — no Cancun opcodes (`mcopy`, transient storage, etc.).
- Base contracts: OpenZeppelin 5.1.0 (sandbox pinned) — `ERC20`, `Ownable2Step`, `Pausable`, `ReentrancyGuard`, `SafeERC20`.
- `Ownable2Step` ensures the admin role cannot be transferred without acceptance.

---

## 6. Transaction & Execution Model

All state changes are atomic. CEI discipline applied:
- `mint`: check allowance/balance → effects (update `reserveMintedSupply` tracking: not needed here, just mint) → interaction (pull USDC via `safeTransferFrom`). Wait — actually CEI means we must call `safeTransferFrom` BEFORE minting to prevent flash-loan exploit. Order: transfer USDC in → _mint xUSD.
- `redeem`: check balance → burn xUSD first (effect) → transfer USDC out (interaction). This way even a reentrant call re-enters with already-reduced xUSD balance.
- `mintByReserve`: no external call except `_mint` (safe), so no reentrancy risk.
- `ReentrancyGuard` on `mint` and `redeem` as defense in depth.

---

## 7. Chain Standards & Interfaces

- Implements **ERC-20** (OpenZeppelin `ERC20`).
- No ERC-2612 (permit) in v1 — users must `approve` before calling `mint`.
- No ERC-1271 needed (no contract-account signing paths).

---

## 8. Architecture Overview

```mermaid
sequenceDiagram
    participant User
    participant USDC
    participant XReserve
    participant Reserve

    Note over User, XReserve: User mint flow
    User->>USDC: approve(XReserve, amount)
    User->>XReserve: mint(amount)
    XReserve->>USDC: safeTransferFrom(user, contract, amount)
    XReserve->>XReserve: _mint(user, amount) [xUSD]

    Note over User, XReserve: User redeem flow
    User->>XReserve: redeem(amount)
    XReserve->>XReserve: _burn(user, amount) [xUSD]
    XReserve->>USDC: safeTransfer(user, amount)

    Note over Reserve, XReserve: Reserve mint flow
    Reserve->>XReserve: mintByReserve(to, amount)
    XReserve->>XReserve: _mint(to, amount) [xUSD]
```

**Flow of funds:**

| Step | Who moves what | Invariant |
|---|---|---|
| User calls `mint(N)` | N USDC moves from user → contract | `usdc.balanceOf(contract)` increases by N |
| xUSD minted to user | N xUSD created | `totalSupply` increases by N; backed supply increases by N |
| User calls `redeem(N)` | N xUSD burned from user | `totalSupply` decreases by N |
| USDC sent to user | N USDC moves from contract → user | `usdc.balanceOf(contract)` decreases by N |
| Resting state | Contract holds USDC = user-minted xUSD | `usdc.balanceOf(contract) >= totalSupply - reserveMintedSupply` |

---

## 9. Contract Design

### Roles

| Role | Holder | Permissions | Notes |
|---|---|---|---|
| `owner` (admin) | Deployer | `pause`, `unpause`, `setPendingReserve`, `rescueERC20`, `transferOwnership` | `Ownable2Step` — must be accepted |
| `reserve` | Initially deployer | `mintByReserve` | Two-step via `setPendingReserve` / `acceptReserve` |

### Storage Layout

```solidity
// Inherited from ERC20
mapping(address => uint256) _balances;
mapping(address => mapping(address => uint256)) _allowances;
uint256 _totalSupply;
string _name;   // "xUSD"
string _symbol; // "xUSD"

// Inherited from Ownable2Step
address private _owner;
address private _pendingOwner;

// Inherited from Pausable
bool private _paused;

// XReserve-specific
IERC20 public usdc;                 // Arc Testnet USDC: 0x3600...0000
address public reserve;             // Current reserve address
address public pendingReserve;      // Pending reserve (two-step)
uint256 public reserveMintedSupply; // xUSD minted via mintByReserve (unbacked)
```

### Modifiers

| Modifier | Guard |
|---|---|
| `onlyOwner` (OZ) | `msg.sender == owner()` |
| `whenNotPaused` (OZ) | `!paused()` |
| `nonReentrant` (OZ) | Reentrancy lock |
| `onlyReserve` (custom) | `msg.sender == reserve` |

### Functions (Write)

| Function | Caller | State mutated | Events | Reverts |
|---|---|---|---|---|
| `constructor(address _usdc, address _reserve)` | Deployer | Sets all state | `OwnershipTransferred`, `ReserveSet` | `_usdc == 0` or `_reserve == 0` |
| `mint(uint256 amount)` | Any, not paused | Pulls USDC, mints xUSD | `Transfer(0, user, amount)`, `Minted` | Paused, amount==0, transfer fails |
| `mintByReserve(address to, uint256 amount)` | Reserve only, not paused | Increments `reserveMintedSupply`, mints xUSD | `Transfer(0, to, amount)`, `ReserveMinted` | Paused, not reserve, to==0, amount==0 |
| `redeem(uint256 amount)` | Any holder, not paused | Burns xUSD, sends USDC | `Transfer(user, 0, amount)`, `Redeemed` | Paused, amount==0, insufficient balance, insufficient USDC |
| `pause()` | Owner | `_paused = true` | `Paused` | Not owner |
| `unpause()` | Owner | `_paused = false` | `Unpaused` | Not owner |
| `setPendingReserve(address newReserve)` | Owner | `pendingReserve = newReserve` | `ReservePending` | Not owner, newReserve==0 |
| `acceptReserve()` | `pendingReserve` | `reserve = pendingReserve; pendingReserve = 0` | `ReserveSet` | Not pendingReserve |
| `rescueERC20(address token, address to, uint256 amount)` | Owner | Transfers `amount` of `token` to `to` | (none — SafeERC20 event) | Not owner, solvency check fails for USDC, to==0 |

### Events

| Event | Params | When |
|---|---|---|
| `Minted(address indexed user, uint256 amount)` | user, amount | On `mint` |
| `ReserveMinted(address indexed to, uint256 amount)` | to, amount | On `mintByReserve` |
| `Redeemed(address indexed user, uint256 amount)` | user, amount | On `redeem` |
| `ReserveSet(address indexed newReserve)` | newReserve | On `acceptReserve` and constructor |
| `ReservePending(address indexed pendingReserve)` | pendingReserve | On `setPendingReserve` |

---

## 10. Deployment & Initialization

Constructor args:
1. `_usdc` — Arc Testnet USDC: `0x3600000000000000000000000000000000000000`
2. `_reserve` — Initially set to the platform deployer wallet (or deployer address)

No initializer pattern needed (not upgradeable). `Ownable2Step` is initialized in the `Ownable` constructor via `_transferOwnership(msg.sender)`.

Init runbook:
1. Deploy `XReserve(usdcAddress, reserveAddress)` from deployer wallet.
2. Deployer wallet holds `owner` and `reserve` roles.
3. (Optional) Call `setPendingReserve(newAddress)` → new address calls `acceptReserve()` to hand off the minting key.

---

## 11. Upgradeability

**Not upgradeable.** No proxy. Migration story: deploy a new `XReserve`, redirect integrators to the new address. Existing xUSD holders redeem before the old contract is deprecated.

---

## 12. Key Management & Signing

- Owner key: cold/hardware wallet recommended in production.
- Reserve key: hot wallet (needs to sign `mintByReserve` frequently). Separate from owner key per least-privilege rule.
- No off-chain signing or EIP-712 in v1.

---

## 13. Security Considerations

| Vulnerability | Applicable? | Mitigation |
|---|---|---|
| Reentrancy | Yes — `mint` (pulls USDC), `redeem` (pushes USDC) | CEI ordering + `nonReentrant` |
| Access control | Yes | `onlyOwner`, `onlyReserve`, `whenNotPaused` |
| Integer overflow/underflow | Solidity ≥0.8 checked | No `unchecked` blocks on money paths |
| Unchecked external call / return | Yes (USDC transfer) | `SafeERC20` wraps all transfers |
| Fee-on-transfer / rebasing tokens | Yes (collateral = USDC) | USDC is not rebasing; amount received equals transferred on Arc |
| Signature replay | No signing in v1 | N/A |
| Front-running / MEV | Low — no price oracle, 1:1 peg | No slippage risk; pauses mitigate emergency scenarios |
| Flash-loan / price manipulation | Low — no oracle | Peg is hardcoded 1:1; flash-loan cannot manipulate the rate |
| Oracle manipulation | N/A — no oracle | — |
| Denial of service | Low | No loops; pull-over-push for USDC rescue |
| Delegatecall / proxy safety | N/A — not upgradeable | — |
| Timestamp / block dependence | N/A | — |
| Approval persistence | Low — users approve contract | Users should approve exact amounts; noted in docs |
| Centralization risk | Yes — single reserve key | Two-step rotation; separate owner/reserve keys; pause as circuit breaker |
| Reserve minting unbacked supply | By design | `reserveMintedSupply` tracked; rescue guard ensures backed supply always redeemable |

---

## 14. Trust Model & Threat Analysis

| Actor | Max damage if key compromised | Mitigation | Detection |
|---|---|---|---|
| Owner | Pause contract, drain rescue-able tokens, rotate reserve key | Multisig in production; `Ownable2Step` prevents accidental transfer | Monitor `Paused`, `ReservePending` events |
| Reserve | Mint unlimited unbacked xUSD, diluting existing holders | Two-step rotation enables quick key rotation; `mintByReserve` supply tracked separately | Monitor `ReserveMinted` events for unexpected volume |

---

## 15. Emergency Response & Circuit Breakers

- `pause()` / `unpause()` — owner-only; blocks all user mint/redeem.
- `rescueERC20` — recovers tokens accidentally sent to the contract. USDC rescue is guarded: can only remove USDC beyond the amount backing user-minted xUSD.
- Incident playbook: (1) Owner calls `pause()`. (2) Investigate. (3) Optionally rotate reserve with two-step. (4) `unpause()` when safe.

---

## 16. Failure Scenarios

- **`mint` fails mid-way:** `safeTransferFrom` reverts → entire tx reverts → no xUSD minted, no USDC moved. Contract stays consistent.
- **`redeem` after partial USDC rescue:** Rescue guard prevents removing USDC below backed supply. Redeem always has enough USDC.
- **Reserve key compromised:** Owner calls `pause()` immediately, then `setPendingReserve(newAddress)`. New address calls `acceptReserve()`. Owner `unpause()`s.

---

## 17. Priorities & Tradeoffs

| Decision | Tradeoff | Rationale |
|---|---|---|
| Non-upgradeable | Less flexibility, forced migration on bugs | Simpler trust model; no proxy storage layout risks |
| Reserve can mint unbacked xUSD | Dilution risk for holders | Allows the xReserve use case (reserve-backed minting) while keeping code simple |
| 1:1 USDC collateral | No leverage for users | Simplest, safest starting point; avoids liquidation logic |
| No fee in v1 | No revenue | Reduces complexity; fee can be added in v2 |

---

## 18. Testing Strategy

- **Unit tests (Foundry):** Happy path mint/redeem, revert paths (paused, non-reserve, zero address, insufficient balance), events, fuzz on amounts.
- **Invariant:** `usdc.balanceOf(contract) >= totalSupply - reserveMintedSupply` always.
- **Static analysis:** Slither on production contract.
- **Integration:** Post-deploy calls against Arc Testnet via Circle developer-controlled wallets.

Run: `forge test -v` and `forge test --gas-report`.

---

## 19. Third-party Libraries

| Library | Version | Why | Security-reviewed? |
|---|---|---|---|
| `@openzeppelin/contracts` | 5.1.0 (pinned) | ERC20, Ownable2Step, Pausable, ReentrancyGuard, SafeERC20 | Yes (OZ audits) |

---

## 20. Monitoring & Alerting

| Event | Threshold | Severity | Action |
|---|---|---|---|
| `ReserveMinted` | Unexpected large amount | High | Investigate reserve key |
| `Paused` | Any | Medium | Confirm intentional |
| `ReservePending` | Any | Low | Confirm intentional rotation |
