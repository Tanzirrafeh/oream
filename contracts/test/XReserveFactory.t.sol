// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test, console2} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

import {XReserveFactory} from "../XReserveFactory.sol";
import {FxToken} from "../FxToken.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";

// ─────────────────────────────────────────────────────────────────────────────
// Invariant handler
// ─────────────────────────────────────────────────────────────────────────────

contract FactoryHandler is Test {
    XReserveFactory public factory;
    MockERC20        public usdc;
    address          public oracleAddr;

    string[]  public codes;
    address[] public actors;

    // ghost: total USDC deposited minus USDC withdrawn (per this handler session)
    uint256 public ghostTotalReserve;

    constructor(
        XReserveFactory _factory,
        MockERC20        _usdc,
        address          _oracle,
        string[] memory  _codes,
        address[] memory _actors
    ) {
        factory   = _factory;
        usdc      = _usdc;
        oracleAddr = _oracle;
        codes     = _codes;
        actors    = _actors;
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    function _randomCode(uint256 seed) internal view returns (string memory) {
        return codes[seed % codes.length];
    }

    function _randomActor(uint256 seed) internal view returns (address) {
        return actors[seed % actors.length];
    }

    // ── actions ──────────────────────────────────────────────────────────────

    /// @dev Mint fxTokens for a random actor with a bounded USDC amount.
    function mint(uint256 actorSeed, uint256 codeSeed, uint256 amount) external {
        string memory code = _randomCode(codeSeed);
        address actor      = _randomActor(actorSeed);
        amount             = bound(amount, 1, 1_000_000e6);

        // Ensure actor has USDC and has approved the factory
        usdc.mint(actor, amount);
        vm.prank(actor);
        usdc.approve(address(factory), amount);

        // Check bootstrap condition: if supply == 0 we need a fresh rate
        address token = factory.tokens(code);
        if (token == address(0)) return;
        uint256 supply = IERC20(token).totalSupply();
        if (supply == 0) {
            // keep rate fresh
            vm.prank(oracleAddr);
            try factory.setRate(code, 110_000_000) {} catch {}
        }

        vm.prank(actor);
        try factory.mint(code, amount) {
            ghostTotalReserve += amount;
        } catch {}
    }

    /// @dev Redeem all fxTokens held by a random actor.
    function redeem(uint256 actorSeed, uint256 codeSeed) external {
        string memory code = _randomCode(codeSeed);
        address actor      = _randomActor(actorSeed);

        address token = factory.tokens(code);
        if (token == address(0)) return;
        uint256 bal = IERC20(token).balanceOf(actor);
        if (bal == 0) return;

        uint256 usdcBefore = usdc.balanceOf(actor);
        vm.prank(actor);
        try factory.redeem(code, bal) {
            uint256 usdcOut = usdc.balanceOf(actor) - usdcBefore;
            ghostTotalReserve -= usdcOut;
        } catch {}
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Main test contract
// ─────────────────────────────────────────────────────────────────────────────

contract XReserveFactoryTest is Test {
    // ── actors ────────────────────────────────────────────────────────────────
    address internal owner   = makeAddr("owner");
    address internal alice   = makeAddr("alice");
    address internal bob     = makeAddr("bob");
    address internal oracleAcc = makeAddr("oracle");
    address internal stranger = makeAddr("stranger");

    // ── contracts ────────────────────────────────────────────────────────────
    MockERC20        internal usdc;
    XReserveFactory  internal factory;

    // ── constants ────────────────────────────────────────────────────────────
    string  internal constant BDT_CODE   = "BDT";
    string  internal constant BDT_NAME   = "Bangladeshi Taka";
    string  internal constant BDT_SYMBOL = "bdtX";

    // BDT ≈ 110 per USDC → rate = 110 * 1e6 = 110_000_000
    uint256 internal constant BDT_RATE = 110_000_000;

    uint256 internal constant INITIAL_USDC = 10_000_000e6; // 10 M USDC

    // ─────────────────────────────────────────────────────────────────────────
    // setUp – fresh state before every test
    // ─────────────────────────────────────────────────────────────────────────

    function setUp() public {
        // Deploy USDC mock (6 decimals)
        usdc = new MockERC20("Mock USDC", "mUSDC", 6);

        // Deploy factory as owner
        vm.prank(owner);
        factory = new XReserveFactory(address(usdc), oracleAcc);

        // Mint USDC to alice and bob for convenience
        usdc.mint(alice, INITIAL_USDC);
        usdc.mint(bob,   INITIAL_USDC);

        // Alice and bob give max approval to factory
        vm.prank(alice);
        usdc.approve(address(factory), type(uint256).max);
        vm.prank(bob);
        usdc.approve(address(factory), type(uint256).max);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Internal helpers
    // ─────────────────────────────────────────────────────────────────────────

    /// Creates BDT currency and returns its FxToken address.
    function _createBDT() internal returns (address tokenAddr) {
        vm.prank(owner);
        factory.createCurrency(BDT_CODE, BDT_NAME, BDT_SYMBOL);
        tokenAddr = factory.tokens(BDT_CODE);
    }

    /// Sets BDT rate (as oracle) and warps timestamp to now so it is fresh.
    function _setFreshBDTRate(uint256 rate) internal {
        vm.prank(oracleAcc);
        factory.setRate(BDT_CODE, rate);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 1. createCurrency
    // ─────────────────────────────────────────────────────────────────────────

    function test_CreateCurrency_DeploysFxToken() public {
        address tokenAddr = _createBDT();

        // token address is stored
        assertNotEq(tokenAddr, address(0));
        assertEq(factory.tokens(BDT_CODE), tokenAddr);

        // code is pushed to the array
        assertEq(factory.currencyCodes(0), BDT_CODE);

        // FxToken has correct metadata
        FxToken ft = FxToken(tokenAddr);
        assertEq(ft.name(),     BDT_NAME);
        assertEq(ft.symbol(),   BDT_SYMBOL);
        assertEq(ft.decimals(), 6);

        // Factory owns the FxToken (needed for mint/burn)
        assertEq(ft.owner(), address(factory));
    }

    function test_CreateCurrency_EmitsCurrencyCreated() public {
        // Pre-compute the FxToken address the factory will deploy at its current nonce.
        // The factory's deploy nonce starts at 1 (the factory itself consumed nonce 0
        // of the deployer, not of itself).  vm.getNonce gives us the factory's nonce.
        address expectedToken = computeCreateAddress(address(factory), vm.getNonce(address(factory)));

        vm.prank(owner);
        vm.expectEmit(true, true, false, true, address(factory));
        emit XReserveFactory.CurrencyCreated(BDT_CODE, expectedToken, BDT_NAME, BDT_SYMBOL);
        factory.createCurrency(BDT_CODE, BDT_NAME, BDT_SYMBOL);

        // Also verify the stored token matches our prediction
        assertEq(factory.tokens(BDT_CODE), expectedToken);
    }

    function test_CreateCurrency_RevertIfDuplicate() public {
        _createBDT();

        vm.prank(owner);
        vm.expectRevert(
            abi.encodeWithSelector(XReserveFactory.CurrencyAlreadyExists.selector, BDT_CODE)
        );
        factory.createCurrency(BDT_CODE, BDT_NAME, BDT_SYMBOL);
    }

    function test_CreateCurrency_RevertIfNonOwner() public {
        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger)
        );
        factory.createCurrency(BDT_CODE, BDT_NAME, BDT_SYMBOL);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 2. setRate
    // ─────────────────────────────────────────────────────────────────────────

    function test_SetRate_StoresRateAndTimestamp() public {
        _createBDT();

        uint256 tsBefore = block.timestamp;
        vm.warp(tsBefore + 100);

        _setFreshBDTRate(BDT_RATE);

        assertEq(factory.rates(BDT_CODE), BDT_RATE);
        assertEq(factory.rateUpdatedAt(BDT_CODE), block.timestamp);
    }

    function test_SetRate_EmitsRateUpdated() public {
        _createBDT();
        uint256 ts = block.timestamp;

        vm.prank(oracleAcc);
        vm.expectEmit(true, false, false, true, address(factory));
        emit XReserveFactory.RateUpdated(BDT_CODE, BDT_RATE, ts);
        factory.setRate(BDT_CODE, BDT_RATE);
    }

    function test_SetRate_RevertIfNotOracle() public {
        _createBDT();

        vm.prank(stranger);
        vm.expectRevert(XReserveFactory.NotOracle.selector);
        factory.setRate(BDT_CODE, BDT_RATE);
    }

    function test_SetRate_RevertOnZeroRate() public {
        _createBDT();

        vm.prank(oracleAcc);
        vm.expectRevert(XReserveFactory.ZeroAmount.selector);
        factory.setRate(BDT_CODE, 0);
    }

    function test_SetRate_RevertOnCurrencyNotFound() public {
        // BDT not created yet
        vm.prank(oracleAcc);
        vm.expectRevert(
            abi.encodeWithSelector(XReserveFactory.CurrencyNotFound.selector, BDT_CODE)
        );
        factory.setRate(BDT_CODE, BDT_RATE);
    }

    function test_SetRate_RevertOnExcessiveDeviationUpward() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        // oldRate = 110_000_000; new rate > oldRate * 50 → 50× + 1
        uint256 tooHigh = BDT_RATE * 51;
        vm.prank(oracleAcc);
        vm.expectRevert(
            abi.encodeWithSelector(
                XReserveFactory.RateDeviationTooLarge.selector,
                BDT_CODE,
                BDT_RATE,
                tooHigh
            )
        );
        factory.setRate(BDT_CODE, tooHigh);
    }

    function test_SetRate_RevertOnExcessiveDeviationDownward() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        // newRate * 50 < oldRate → drop below 1/50th
        uint256 tooLow = BDT_RATE / 51;
        vm.prank(oracleAcc);
        vm.expectRevert(
            abi.encodeWithSelector(
                XReserveFactory.RateDeviationTooLarge.selector,
                BDT_CODE,
                BDT_RATE,
                tooLow
            )
        );
        factory.setRate(BDT_CODE, tooLow);
    }

    function test_SetRate_AllowsMaxDeviationExactly() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        // Exactly 50× is allowed (boundary: rate > oldRate * 50 means 50x is fine)
        uint256 exactly50x = BDT_RATE * 50;
        vm.prank(oracleAcc);
        factory.setRate(BDT_CODE, exactly50x);  // must not revert
        assertEq(factory.rates(BDT_CODE), exactly50x);
    }

    // setRates (batch) – basic happy path
    function test_SetRates_BatchUpdatesMultipleRates() public {
        _createBDT();
        // Create a second currency
        vm.prank(owner);
        factory.createCurrency("EUR", "Euro", "eurX");

        string[] memory codes2 = new string[](2);
        codes2[0] = BDT_CODE;
        codes2[1] = "EUR";

        uint256[] memory ratesArr = new uint256[](2);
        ratesArr[0] = BDT_RATE;
        ratesArr[1] = 920_000; // EUR ≈ 0.92 per USDC? reversed — just testing storage

        vm.prank(oracleAcc);
        factory.setRates(codes2, ratesArr);

        assertEq(factory.rates(BDT_CODE), BDT_RATE);
        assertEq(factory.rates("EUR"), 920_000);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 3. mint (bootstrap – totalSupply == 0)
    // ─────────────────────────────────────────────────────────────────────────

    function test_Mint_Bootstrap_UsesOracleRate() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        uint256 usdcAmount = 100e6; // 100 USDC
        // expected fxAmount = 100e6 * 110_000_000 / 1e6 = 11_000e6
        uint256 expectedFx = (usdcAmount * BDT_RATE) / 1e6;

        vm.prank(alice);
        factory.mint(BDT_CODE, usdcAmount);

        FxToken ft = FxToken(factory.tokens(BDT_CODE));
        assertEq(ft.balanceOf(alice), expectedFx);
        assertEq(ft.totalSupply(),    expectedFx);
        assertEq(factory.usdcReserve(BDT_CODE), usdcAmount);
        assertEq(usdc.balanceOf(address(factory)), usdcAmount);
    }

    function test_Mint_Bootstrap_EmitsMinted() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        uint256 usdcAmount = 100e6;
        uint256 expectedFx = (usdcAmount * BDT_RATE) / 1e6;

        vm.prank(alice);
        vm.expectEmit(true, true, false, true, address(factory));
        emit XReserveFactory.Minted(BDT_CODE, alice, usdcAmount, expectedFx);
        factory.mint(BDT_CODE, usdcAmount);
    }

    function test_Mint_Bootstrap_RevertIfRateNotSet() public {
        _createBDT();
        // No rate set

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(XReserveFactory.RateNotSet.selector, BDT_CODE)
        );
        factory.mint(BDT_CODE, 100e6);
    }

    function test_Mint_Bootstrap_RevertIfRateStale() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        // Advance time beyond the 1-hour freshness window
        skip(3601);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                XReserveFactory.RateStale.selector,
                BDT_CODE,
                factory.rateUpdatedAt(BDT_CODE)
            )
        );
        factory.mint(BDT_CODE, 100e6);
    }

    function test_Mint_RevertIfZeroAmount() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        vm.prank(alice);
        vm.expectRevert(XReserveFactory.ZeroAmount.selector);
        factory.mint(BDT_CODE, 0);
    }

    function test_Mint_RevertIfCurrencyNotFound() public {
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(XReserveFactory.CurrencyNotFound.selector, BDT_CODE)
        );
        factory.mint(BDT_CODE, 100e6);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 4. mint (pro-rata – totalSupply > 0)
    // ─────────────────────────────────────────────────────────────────────────

    function test_Mint_ProRata_UsesShareFormula() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        uint256 aliceUsdc = 100e6;
        uint256 aliceFx   = (aliceUsdc * BDT_RATE) / 1e6; // bootstrap

        vm.prank(alice);
        factory.mint(BDT_CODE, aliceUsdc);

        // Change oracle rate dramatically — should NOT affect pro-rata mint
        vm.prank(oracleAcc);
        factory.setRate(BDT_CODE, BDT_RATE * 2);

        uint256 bobUsdc = 50e6;
        // Pro-rata: fxOut = bobUsdc * totalSupply / poolUsdc
        //                 = 50e6 * aliceFx / 100e6
        uint256 expectedBobFx = (bobUsdc * aliceFx) / aliceUsdc;

        vm.prank(bob);
        factory.mint(BDT_CODE, bobUsdc);

        FxToken ft = FxToken(factory.tokens(BDT_CODE));
        assertEq(ft.balanceOf(bob), expectedBobFx);
    }

    function test_Mint_ProRata_IgnoresOracleRateChange() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        // Alice bootstraps
        vm.prank(alice);
        factory.mint(BDT_CODE, 100e6);

        uint256 supplyAfterAlice = FxToken(factory.tokens(BDT_CODE)).totalSupply();
        uint256 reserveAfterAlice = factory.usdcReserve(BDT_CODE);

        // Oracle pushes a 10x rate (would change bootstrap amount dramatically)
        // rate * 10 is fine since it's < 50x deviation
        vm.prank(oracleAcc);
        factory.setRate(BDT_CODE, BDT_RATE * 10);

        uint256 bobUsdc = 200e6;
        uint256 expectedBobFx = (bobUsdc * supplyAfterAlice) / reserveAfterAlice;

        vm.prank(bob);
        factory.mint(BDT_CODE, bobUsdc);

        assertEq(FxToken(factory.tokens(BDT_CODE)).balanceOf(bob), expectedBobFx);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 5. redeem
    // ─────────────────────────────────────────────────────────────────────────

    function test_Redeem_ProRataUsdcOut() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        uint256 usdcIn = 100e6;
        vm.prank(alice);
        factory.mint(BDT_CODE, usdcIn);

        FxToken ft      = FxToken(factory.tokens(BDT_CODE));
        uint256 aliceFx = ft.balanceOf(alice);

        // Redeem half
        uint256 half       = aliceFx / 2;
        uint256 supply     = ft.totalSupply();
        uint256 poolUsdc   = factory.usdcReserve(BDT_CODE);
        uint256 expectedOut = (half * poolUsdc) / supply;

        uint256 usdcBefore = usdc.balanceOf(alice);

        vm.prank(alice);
        factory.redeem(BDT_CODE, half);

        assertEq(usdc.balanceOf(alice) - usdcBefore, expectedOut);
        assertEq(ft.balanceOf(alice), aliceFx - half);
        assertEq(factory.usdcReserve(BDT_CODE), poolUsdc - expectedOut);
    }

    function test_Redeem_EmitsRedeemed() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        vm.prank(alice);
        factory.mint(BDT_CODE, 100e6);

        FxToken ft      = FxToken(factory.tokens(BDT_CODE));
        uint256 aliceFx = ft.balanceOf(alice);
        uint256 supply  = ft.totalSupply();
        uint256 poolUsdc = factory.usdcReserve(BDT_CODE);
        uint256 expectedUsdcOut = (aliceFx * poolUsdc) / supply;

        vm.prank(alice);
        vm.expectEmit(true, true, false, true, address(factory));
        emit XReserveFactory.Redeemed(BDT_CODE, alice, aliceFx, expectedUsdcOut);
        factory.redeem(BDT_CODE, aliceFx);
    }

    function test_Redeem_RevertIfZeroFxAmount() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        vm.prank(alice);
        factory.mint(BDT_CODE, 100e6);

        vm.prank(alice);
        vm.expectRevert(XReserveFactory.ZeroAmount.selector);
        factory.redeem(BDT_CODE, 0);
    }

    function test_Redeem_RevertIfZeroSupply() public {
        _createBDT();
        // No tokens minted yet → supply == 0

        vm.prank(alice);
        vm.expectRevert(XReserveFactory.ZeroAmount.selector);
        factory.redeem(BDT_CODE, 1);
    }

    function test_Redeem_RevertIfCurrencyNotFound() public {
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(XReserveFactory.CurrencyNotFound.selector, BDT_CODE)
        );
        factory.redeem(BDT_CODE, 1);
    }

    function test_Redeem_RevertIfUsdcOutIsZero() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        // Mint a large amount so 1 fxUnit → 0 USDC due to floor division
        uint256 bigUsdc = 1_000_000e6;
        usdc.mint(alice, bigUsdc);
        vm.prank(alice);
        factory.mint(BDT_CODE, bigUsdc);

        // fxAmount = bigUsdc * BDT_RATE / 1e6 = 110_000_000_000e6
        // Redeem 1 fxUnit: usdcOut = 1 * bigUsdc / fxTotalSupply < 1 → zero
        vm.prank(alice);
        vm.expectRevert(XReserveFactory.ZeroAmount.selector);
        factory.redeem(BDT_CODE, 1);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 6. Mint + redeem round-trip
    // ─────────────────────────────────────────────────────────────────────────

    function test_RoundTrip_FullRedeem_GetsBackDeposit() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        uint256 deposit = 100e6;
        uint256 usdcBefore = usdc.balanceOf(alice);

        vm.prank(alice);
        factory.mint(BDT_CODE, deposit);

        FxToken ft      = FxToken(factory.tokens(BDT_CODE));
        uint256 aliceFx = ft.balanceOf(alice);

        vm.prank(alice);
        factory.redeem(BDT_CODE, aliceFx);

        uint256 usdcAfter = usdc.balanceOf(alice);

        // Due to floor division, returned USDC <= deposited
        assertLe(usdcBefore - usdcAfter, 1); // at most 1 unit of rounding loss
        assertEq(ft.balanceOf(alice), 0);
        assertEq(ft.totalSupply(),    0);
    }

    function test_RoundTrip_TwoUsers_BothGetProportionalReturn() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        // Alice bootstraps with 100 USDC
        vm.prank(alice);
        factory.mint(BDT_CODE, 100e6);

        // Bob joins with 50 USDC (pro-rata)
        vm.prank(bob);
        factory.mint(BDT_CODE, 50e6);

        FxToken ft = FxToken(factory.tokens(BDT_CODE));

        uint256 aliceFx  = ft.balanceOf(alice);
        uint256 bobFx    = ft.balanceOf(bob);

        uint256 aliceUsdcBefore = usdc.balanceOf(alice);
        uint256 bobUsdcBefore   = usdc.balanceOf(bob);

        vm.prank(alice);
        factory.redeem(BDT_CODE, aliceFx);
        vm.prank(bob);
        factory.redeem(BDT_CODE, bobFx);

        uint256 aliceUsdcRecovered = usdc.balanceOf(alice) - aliceUsdcBefore;
        uint256 bobUsdcRecovered   = usdc.balanceOf(bob)   - bobUsdcBefore;

        // Within rounding, Alice gets ~100 USDC, Bob gets ~50 USDC
        assertApproxEqAbs(aliceUsdcRecovered, 100e6, 2);
        assertApproxEqAbs(bobUsdcRecovered,    50e6, 2);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 7. Pause
    // ─────────────────────────────────────────────────────────────────────────

    function test_Pause_MintRevertsWhenPaused() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        vm.prank(owner);
        factory.pause();

        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        factory.mint(BDT_CODE, 100e6);
    }

    function test_Pause_RedeemStillWorksWhenPaused() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        // Alice mints before pause
        vm.prank(alice);
        factory.mint(BDT_CODE, 100e6);

        vm.prank(owner);
        factory.pause();

        FxToken ft      = FxToken(factory.tokens(BDT_CODE));
        uint256 aliceFx = ft.balanceOf(alice);

        // redeem has no whenNotPaused — must succeed
        vm.prank(alice);
        factory.redeem(BDT_CODE, aliceFx);  // should not revert

        assertEq(ft.balanceOf(alice), 0);
    }

    function test_Pause_UnpauseRestoresMinting() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        vm.prank(owner);
        factory.pause();

        vm.prank(owner);
        factory.unpause();

        vm.prank(alice);
        factory.mint(BDT_CODE, 100e6);  // should succeed after unpause

        FxToken ft = FxToken(factory.tokens(BDT_CODE));
        assertGt(ft.balanceOf(alice), 0);
    }

    function test_Pause_RevertIfNonOwnerPauses() public {
        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger)
        );
        factory.pause();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 8. Oracle rotation (two-step)
    // ─────────────────────────────────────────────────────────────────────────

    function test_OracleRotation_SetPendingAndAccept() public {
        address newOracle = makeAddr("newOracle");

        vm.prank(owner);
        vm.expectEmit(true, false, false, true, address(factory));
        emit XReserveFactory.OraclePending(newOracle);
        factory.setPendingOracle(newOracle);

        assertEq(factory.pendingOracle(), newOracle);

        vm.prank(newOracle);
        vm.expectEmit(true, false, false, true, address(factory));
        emit XReserveFactory.OracleSet(newOracle);
        factory.acceptOracle();

        assertEq(factory.oracle(), newOracle);
        assertEq(factory.pendingOracle(), address(0));
    }

    function test_OracleRotation_RevertIfNonPendingCallsAccept() public {
        address newOracle = makeAddr("newOracle");

        vm.prank(owner);
        factory.setPendingOracle(newOracle);

        // stranger (not pendingOracle) tries to accept
        vm.prank(stranger);
        vm.expectRevert(XReserveFactory.NoPendingOracle.selector);
        factory.acceptOracle();

        // Original oracle should be unchanged
        assertEq(factory.oracle(), oracleAcc);
    }

    function test_OracleRotation_RevertAcceptWithNoPending() public {
        // No pending oracle set
        vm.prank(stranger);
        vm.expectRevert(XReserveFactory.NoPendingOracle.selector);
        factory.acceptOracle();
    }

    function test_OracleRotation_RevertIfNonOwnerSetsPending() public {
        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger)
        );
        factory.setPendingOracle(makeAddr("newOracle"));
    }

    function test_OracleRotation_RevertIfZeroAddressPending() public {
        vm.prank(owner);
        vm.expectRevert(XReserveFactory.ZeroAddress.selector);
        factory.setPendingOracle(address(0));
    }

    function test_OracleRotation_NewOracleCanSetRate() public {
        _createBDT();

        address newOracle = makeAddr("newOracle");
        vm.prank(owner);
        factory.setPendingOracle(newOracle);
        vm.prank(newOracle);
        factory.acceptOracle();

        vm.prank(newOracle);
        factory.setRate(BDT_CODE, BDT_RATE); // must succeed

        assertEq(factory.rates(BDT_CODE), BDT_RATE);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 9. rescueERC20
    // ─────────────────────────────────────────────────────────────────────────

    function test_RescueERC20_CanRescueNonUsdcToken() public {
        MockERC20 other = new MockERC20("Other", "OTH", 18);
        other.mint(address(factory), 500e18);

        uint256 ownerBefore = other.balanceOf(owner);

        vm.prank(owner);
        factory.rescueERC20(address(other), owner, 500e18);

        assertEq(other.balanceOf(owner),           ownerBefore + 500e18);
        assertEq(other.balanceOf(address(factory)), 0);
    }

    function test_RescueERC20_CanRescueUsdcSurplus() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        // Alice mints: factory now has 100 USDC reserved
        vm.prank(alice);
        factory.mint(BDT_CODE, 100e6);

        // Donate 50 USDC on top (simulating an accidental send)
        usdc.mint(address(factory), 50e6);

        uint256 ownerBefore = usdc.balanceOf(owner);

        // Rescuing the 50 USDC surplus is safe
        vm.prank(owner);
        factory.rescueERC20(address(usdc), owner, 50e6);

        assertEq(usdc.balanceOf(owner) - ownerBefore, 50e6);
        // Reserve still fully backed
        assertEq(factory.usdcReserve(BDT_CODE), 100e6);
    }

    function test_RescueERC20_RevertIfBreaksSolvency() public {
        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        vm.prank(alice);
        factory.mint(BDT_CODE, 100e6);

        // Trying to rescue 1 USDC from the reserve-backed amount → breaks solvency
        vm.prank(owner);
        vm.expectRevert(
            abi.encodeWithSelector(
                XReserveFactory.RescueBreaksSolvency.selector,
                uint256(100e6 - 1),  // remaining
                uint256(100e6)       // totalBacked
            )
        );
        factory.rescueERC20(address(usdc), owner, 1);
    }

    function test_RescueERC20_RevertIfNonOwner() public {
        MockERC20 other = new MockERC20("Other", "OTH", 18);
        other.mint(address(factory), 500e18);

        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger)
        );
        factory.rescueERC20(address(other), stranger, 500e18);
    }

    function test_RescueERC20_RevertIfZeroToAddress() public {
        MockERC20 other = new MockERC20("Other", "OTH", 18);
        other.mint(address(factory), 1e18);

        vm.prank(owner);
        vm.expectRevert(XReserveFactory.ZeroAddress.selector);
        factory.rescueERC20(address(other), address(0), 1e18);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 10. renounceOwnership reverts
    // ─────────────────────────────────────────────────────────────────────────

    function test_RenounceOwnership_AlwaysReverts() public {
        vm.prank(owner);
        vm.expectRevert(XReserveFactory.RenounceDisabled.selector);
        factory.renounceOwnership();
    }

    function test_RenounceOwnership_RevertsForNonOwnerToo() public {
        // The pure override always reverts regardless of caller
        vm.prank(stranger);
        vm.expectRevert(XReserveFactory.RenounceDisabled.selector);
        factory.renounceOwnership();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 11. Constructor
    // ─────────────────────────────────────────────────────────────────────────

    function test_Constructor_SetsUsdcAndOracle() public view {
        assertEq(address(factory.usdc()), address(usdc));
        assertEq(factory.oracle(), oracleAcc);
        assertEq(factory.owner(), owner);
        assertEq(factory.pendingOracle(), address(0));
    }

    function test_Constructor_RevertIfZeroUsdcAddress() public {
        vm.expectRevert(XReserveFactory.ZeroAddress.selector);
        new XReserveFactory(address(0), oracleAcc);
    }

    function test_Constructor_RevertIfZeroOracleAddress() public {
        vm.expectRevert(XReserveFactory.ZeroAddress.selector);
        new XReserveFactory(address(usdc), address(0));
    }

    function test_Constructor_RevertIfUsdcHasNoCode() public {
        // EOA address (no code) should trigger ZeroAddress
        vm.expectRevert(XReserveFactory.ZeroAddress.selector);
        new XReserveFactory(makeAddr("eoa"), oracleAcc);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 12. getCurrencyCodes helper
    // ─────────────────────────────────────────────────────────────────────────

    function test_GetCurrencyCodes_ReturnsAllCodes() public {
        vm.prank(owner);
        factory.createCurrency("BDT", "Bangladeshi Taka", "bdtX");
        vm.prank(owner);
        factory.createCurrency("EUR", "Euro", "eurX");

        string[] memory codes2 = factory.getCurrencyCodes();
        assertEq(codes2.length, 2);
        assertEq(codes2[0], "BDT");
        assertEq(codes2[1], "EUR");
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 13. FxToken direct access tests
    // ─────────────────────────────────────────────────────────────────────────

    function test_FxToken_OnlyOwnerCanMint() public {
        _createBDT();
        FxToken ft = FxToken(factory.tokens(BDT_CODE));

        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger)
        );
        ft.mint(stranger, 100);
    }

    function test_FxToken_OnlyOwnerCanBurn() public {
        _createBDT();
        FxToken ft = FxToken(factory.tokens(BDT_CODE));

        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger)
        );
        ft.burn(stranger, 100);
    }

    function test_FxToken_MintRevertOnZeroAddress() public {
        _createBDT();
        FxToken ft = FxToken(factory.tokens(BDT_CODE));

        vm.prank(address(factory));
        vm.expectRevert(FxToken.ZeroAddress.selector);
        ft.mint(address(0), 100);
    }

    function test_FxToken_MintRevertOnZeroAmount() public {
        _createBDT();
        FxToken ft = FxToken(factory.tokens(BDT_CODE));

        vm.prank(address(factory));
        vm.expectRevert(FxToken.ZeroAmount.selector);
        ft.mint(alice, 0);
    }

    function test_FxToken_BurnRevertOnZeroAmount() public {
        _createBDT();
        FxToken ft = FxToken(factory.tokens(BDT_CODE));

        vm.prank(address(factory));
        vm.expectRevert(FxToken.ZeroAmount.selector);
        ft.burn(alice, 0);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 14. Fuzz: round-trip returns ≤ deposited (floor-division property)
    // ─────────────────────────────────────────────────────────────────────────

    function testFuzz_RoundTrip_ReturnedUsdcLeDeposited(uint256 usdcAmount) public {
        usdcAmount = bound(usdcAmount, 1, 1e12); // [1 wei, 1_000_000 USDC]

        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        // Mint enough USDC for the fuzzer
        usdc.mint(alice, usdcAmount);
        vm.prank(alice);
        usdc.approve(address(factory), usdcAmount);

        uint256 aliceBefore = usdc.balanceOf(alice);

        vm.prank(alice);
        // If fxAmount would be 0 the call reverts — that is expected, skip
        try factory.mint(BDT_CODE, usdcAmount) {
            FxToken ft      = FxToken(factory.tokens(BDT_CODE));
            uint256 aliceFx = ft.balanceOf(alice);

            // fxAmount == 0 would have reverted inside mint already
            if (aliceFx == 0) return;

            vm.prank(alice);
            // If usdcOut == 0 the call reverts — that is expected for dust
            try factory.redeem(BDT_CODE, aliceFx) {
                uint256 aliceAfter  = usdc.balanceOf(alice);
                uint256 usdcReturned = aliceAfter - (aliceBefore - usdcAmount);

                // PROPERTY: returned USDC never exceeds what was deposited
                assertLe(usdcReturned, usdcAmount);
            } catch {}
        } catch {}
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 15. Fuzz: pro-rata mint shares scale linearly
    // ─────────────────────────────────────────────────────────────────────────

    function testFuzz_ProRata_SharesScaleWithDeposit(uint256 aliceAmt, uint256 bobAmt) public {
        aliceAmt = bound(aliceAmt, 1e6, 1_000_000e6);   // [1 USDC, 1M USDC]
        bobAmt   = bound(bobAmt,   1e6, 1_000_000e6);

        _createBDT();
        _setFreshBDTRate(BDT_RATE);

        usdc.mint(alice, aliceAmt);
        usdc.mint(bob,   bobAmt);
        vm.prank(alice);
        usdc.approve(address(factory), aliceAmt);
        vm.prank(bob);
        usdc.approve(address(factory), bobAmt);

        // Alice bootstraps
        vm.prank(alice);
        factory.mint(BDT_CODE, aliceAmt);

        FxToken ft         = FxToken(factory.tokens(BDT_CODE));
        uint256 supplyPost = ft.totalSupply();
        uint256 reservePost = factory.usdcReserve(BDT_CODE);

        // Bob joins pro-rata
        uint256 expectedBobFx = (bobAmt * supplyPost) / reservePost;
        vm.prank(bob);
        try factory.mint(BDT_CODE, bobAmt) {
            assertEq(ft.balanceOf(bob), expectedBobFx);
        } catch {}
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Invariant test contract (separate contract, targetContract pattern)
// ─────────────────────────────────────────────────────────────────────────────

contract XReserveFactoryInvariantTest is Test {
    MockERC20        internal usdc;
    XReserveFactory  internal factory;
    FactoryHandler   internal handler;

    address internal owner    = makeAddr("invOwner");
    address internal oracleAcc  = makeAddr("invOracle");
    address internal alice    = makeAddr("invAlice");
    address internal bob      = makeAddr("invBob");

    string internal constant BDT_CODE = "BDT";
    string internal constant EUR_CODE = "EUR";

    function setUp() public {
        usdc = new MockERC20("Mock USDC", "mUSDC", 6);

        vm.prank(owner);
        factory = new XReserveFactory(address(usdc), oracleAcc);

        // Create two currencies
        vm.prank(owner);
        factory.createCurrency(BDT_CODE, "Bangladeshi Taka", "bdtX");
        vm.prank(owner);
        factory.createCurrency(EUR_CODE, "Euro", "eurX");

        // Set initial rates (both fresh)
        vm.prank(oracleAcc);
        factory.setRate(BDT_CODE, 110_000_000);
        vm.prank(oracleAcc);
        factory.setRate(EUR_CODE, 920_000);

        // Build handler
        string[] memory codes = new string[](2);
        codes[0] = BDT_CODE;
        codes[1] = EUR_CODE;

        address[] memory actors = new address[](2);
        actors[0] = alice;
        actors[1] = bob;

        handler = new FactoryHandler(factory, usdc, oracleAcc, codes, actors);

        // Only drive the system through the handler
        targetContract(address(handler));
    }

    /// @notice INVARIANT: sum(usdcReserve[code]) for all codes <= usdc.balanceOf(factory)
    /// The factory must always hold at least as much USDC as it has promised to reserve
    /// holders (it may hold more due to donations, but never less).
    function invariant_UsdcBalanceCoversTotalReserves() public view {
        uint256 totalReserved = 0;
        string[] memory codes = factory.getCurrencyCodes();
        for (uint256 i = 0; i < codes.length; ++i) {
            totalReserved += factory.usdcReserve(codes[i]);
        }
        assertGe(
            usdc.balanceOf(address(factory)),
            totalReserved,
            "factory USDC balance < sum of all usdcReserves"
        );
    }

    /// @notice INVARIANT: for each currency, totalSupply > 0 iff usdcReserve > 0
    /// You can't have supply with no backing, or backing with no supply (after bootstrapping).
    function invariant_SupplyAndReserveConsistency() public view {
        string[] memory codes = factory.getCurrencyCodes();
        for (uint256 i = 0; i < codes.length; ++i) {
            address token = factory.tokens(codes[i]);
            uint256 supply  = IERC20(token).totalSupply();
            uint256 reserve = factory.usdcReserve(codes[i]);
            // supply == 0 iff reserve == 0
            if (supply == 0) {
                assertEq(reserve, 0, "supply==0 but reserve>0");
            }
            if (reserve == 0) {
                assertEq(supply, 0, "reserve==0 but supply>0");
            }
        }
    }
}
