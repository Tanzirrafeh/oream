// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

import {XReserve} from "../XReserve.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";

// ─────────────────────────────────────────────────────────────────────────────
// Handler for invariant tests
// ─────────────────────────────────────────────────────────────────────────────
contract XReserveHandler is Test {
    XReserve public xr;
    MockERC20 public usdc;
    address public owner;
    address public reserve;
    address public user;

    constructor(XReserve _xr, MockERC20 _usdc, address _owner, address _reserve, address _user) {
        xr      = _xr;
        usdc    = _usdc;
        owner   = _owner;
        reserve = _reserve;
        user    = _user;
    }

    /// Mint via normal user path.
    function mint(uint256 amount) external {
        amount = bound(amount, 1, 1e12);
        usdc.mint(user, amount);
        vm.startPrank(user);
        usdc.approve(address(xr), amount);
        xr.mint(amount);
        vm.stopPrank();
    }

    /// MintByReserve path.
    function mintByReserve(uint256 amount) external {
        amount = bound(amount, 1, 1e12);
        usdc.mint(reserve, amount);
        vm.startPrank(reserve);
        usdc.approve(address(xr), amount);
        xr.mintByReserve(user, amount);
        vm.stopPrank();
    }

    /// Redeem: burn up to whatever the user holds.
    function redeem(uint256 amount) external {
        uint256 balance = xr.balanceOf(user);
        if (balance == 0) return;
        amount = bound(amount, 1, balance);
        vm.prank(user);
        xr.redeem(amount);
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Main test contract
// ─────────────────────────────────────────────────────────────────────────────
contract XReserveTest is Test {
    XReserve   internal xr;
    MockERC20  internal usdc;
    MockERC20  internal otherToken;

    address internal owner   = makeAddr("owner");
    address internal reserve = makeAddr("reserve");
    address internal alice   = makeAddr("alice");
    address internal bob     = makeAddr("bob");

    // Convenience
    uint256 internal constant SEED = 1_000_000e6; // 1M USDC (6-dec)

    // ─── setUp ───────────────────────────────────────────────────────────────

    function setUp() public {
        // Deploy a fresh MockERC20 for USDC (6 decimals) and seed actors.
        usdc = new MockERC20("Mock USDC", "mUSDC", 6);
        usdc.mint(alice,   SEED);
        usdc.mint(reserve, SEED);
        usdc.mint(bob,     SEED);

        // Deploy another token for rescueERC20 tests.
        otherToken = new MockERC20("Other", "OTH", 18);
        otherToken.mint(address(this), 1_000e18);

        // Deploy XReserve from `owner`.
        vm.prank(owner);
        xr = new XReserve(address(usdc), reserve);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 1. Deployment & initialisation
    // ─────────────────────────────────────────────────────────────────────────

    function test_DeploymentSetsImmutableUSDC() public view {
        assertEq(address(xr.usdc()), address(usdc));
    }

    function test_DeploymentSetsReserve() public view {
        assertEq(xr.reserve(), reserve);
    }

    function test_DeploymentOwnerIsDeployer() public view {
        assertEq(xr.owner(), owner);
    }

    function test_DeploymentTotalSupplyZero() public view {
        assertEq(xr.totalSupply(), 0);
    }

    function test_DeploymentEmitsReserveSet() public {
        // Re-deploy and capture the event.
        vm.prank(owner);
        vm.expectEmit(true, false, false, false);
        emit XReserve.ReserveSet(reserve);
        new XReserve(address(usdc), reserve);
    }

    function test_DeploymentRevertsOnZeroUSDC() public {
        vm.prank(owner);
        vm.expectRevert(XReserve.ZeroAddress.selector);
        new XReserve(address(0), reserve);
    }

    function test_DeploymentRevertsOnZeroReserve() public {
        vm.prank(owner);
        vm.expectRevert(XReserve.ZeroAddress.selector);
        new XReserve(address(usdc), address(0));
    }

    function test_TokenName() public view {
        assertEq(xr.name(), "xUSD");
    }

    function test_TokenSymbol() public view {
        assertEq(xr.symbol(), "xUSD");
    }

    function test_TokenDecimals() public view {
        assertEq(xr.decimals(), 6);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 2. mint — happy path
    // ─────────────────────────────────────────────────────────────────────────

    function test_MintHappyPath() public {
        uint256 amount = 500e6;

        vm.startPrank(alice);
        usdc.approve(address(xr), amount);
        xr.mint(amount);
        vm.stopPrank();

        // xUSD minted 1:1
        assertEq(xr.balanceOf(alice), amount);
        // USDC pulled into contract
        assertEq(usdc.balanceOf(address(xr)), amount);
        // alice's USDC reduced
        assertEq(usdc.balanceOf(alice), SEED - amount);
    }

    function test_MintEmitsMinted() public {
        uint256 amount = 100e6;

        vm.startPrank(alice);
        usdc.approve(address(xr), amount);
        vm.expectEmit(true, false, false, true, address(xr));
        emit XReserve.Minted(alice, amount);
        xr.mint(amount);
        vm.stopPrank();
    }

    function test_MintIncreasesTotalSupply() public {
        uint256 amount = 200e6;

        vm.startPrank(alice);
        usdc.approve(address(xr), amount);
        xr.mint(amount);
        vm.stopPrank();

        assertEq(xr.totalSupply(), amount);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 3. mint — revert paths
    // ─────────────────────────────────────────────────────────────────────────

    function test_MintRevertsWhenPaused() public {
        vm.prank(owner);
        xr.pause();

        vm.prank(alice);
        usdc.approve(address(xr), 100e6);
        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        xr.mint(100e6);
    }

    function test_MintRevertsOnZeroAmount() public {
        vm.prank(alice);
        usdc.approve(address(xr), 0);
        vm.prank(alice);
        vm.expectRevert(XReserve.ZeroAmount.selector);
        xr.mint(0);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 4. mintByReserve — happy path
    // ─────────────────────────────────────────────────────────────────────────

    function test_MintByReserveHappyPath() public {
        uint256 amount = 300e6;

        vm.startPrank(reserve);
        usdc.approve(address(xr), amount);
        xr.mintByReserve(alice, amount);
        vm.stopPrank();

        assertEq(xr.balanceOf(alice), amount);
        assertEq(usdc.balanceOf(address(xr)), amount);
        assertEq(usdc.balanceOf(reserve), SEED - amount);
    }

    function test_MintByReserveEmitsReserveMinted() public {
        uint256 amount = 50e6;

        vm.startPrank(reserve);
        usdc.approve(address(xr), amount);
        vm.expectEmit(true, false, false, true, address(xr));
        emit XReserve.ReserveMinted(alice, amount);
        xr.mintByReserve(alice, amount);
        vm.stopPrank();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 5. mintByReserve — revert paths
    // ─────────────────────────────────────────────────────────────────────────

    function test_MintByReserveRevertsWhenPaused() public {
        vm.prank(owner);
        xr.pause();

        vm.startPrank(reserve);
        usdc.approve(address(xr), 100e6);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        xr.mintByReserve(alice, 100e6);
        vm.stopPrank();
    }

    function test_MintByReserveRevertsOnZeroTo() public {
        vm.startPrank(reserve);
        usdc.approve(address(xr), 100e6);
        vm.expectRevert(XReserve.ZeroAddress.selector);
        xr.mintByReserve(address(0), 100e6);
        vm.stopPrank();
    }

    function test_MintByReserveRevertsOnZeroAmount() public {
        vm.startPrank(reserve);
        usdc.approve(address(xr), 0);
        vm.expectRevert(XReserve.ZeroAmount.selector);
        xr.mintByReserve(alice, 0);
        vm.stopPrank();
    }

    function test_MintByReserveRevertsFromNonReserve() public {
        vm.startPrank(alice);
        usdc.approve(address(xr), 100e6);
        vm.expectRevert(XReserve.NotReserve.selector);
        xr.mintByReserve(alice, 100e6);
        vm.stopPrank();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 6. redeem — happy path
    // ─────────────────────────────────────────────────────────────────────────

    function _mintForAlice(uint256 amount) internal {
        vm.startPrank(alice);
        usdc.approve(address(xr), amount);
        xr.mint(amount);
        vm.stopPrank();
    }

    function test_RedeemHappyPath() public {
        uint256 amount = 400e6;
        _mintForAlice(amount);

        vm.prank(alice);
        xr.redeem(amount);

        assertEq(xr.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(alice), SEED); // got USDC back
        assertEq(usdc.balanceOf(address(xr)), 0);
        assertEq(xr.totalSupply(), 0);
    }

    function test_RedeemEmitsRedeemed() public {
        uint256 amount = 100e6;
        _mintForAlice(amount);

        vm.prank(alice);
        vm.expectEmit(true, false, false, true, address(xr));
        emit XReserve.Redeemed(alice, amount, amount);
        xr.redeem(amount);
    }

    function test_RedeemPartialAmount() public {
        uint256 mintAmount = 600e6;
        uint256 redeemAmount = 250e6;
        _mintForAlice(mintAmount);

        vm.prank(alice);
        xr.redeem(redeemAmount);

        assertEq(xr.balanceOf(alice), mintAmount - redeemAmount);
        assertEq(usdc.balanceOf(alice), SEED - mintAmount + redeemAmount);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 7. redeem — revert paths
    // ─────────────────────────────────────────────────────────────────────────

    function test_RedeemRevertsOnInsufficientXUSDBalance() public {
        // Alice has 0 xUSD; trying to redeem 1 should revert with ERC20 burn error.
        vm.prank(alice);
        // Redeem checks USDC balance first; alice holds no xUSD so _burn will fail.
        // Actually the contract first checks usdcBalance >= amount, then burns.
        // alice tries to redeem 1e6 but contract has no USDC → InsufficientUSDCBalance.
        vm.expectRevert(
            abi.encodeWithSelector(
                XReserve.InsufficientUSDCBalance.selector,
                uint256(0),
                uint256(1e6)
            )
        );
        xr.redeem(1e6);
    }

    function test_RedeemRevertsWhenContractHasInsufficientUSDC() public {
        // Mint some xUSD for alice, then drain USDC from the contract via rescue
        // to simulate insolvency, and verify redeem reverts.
        uint256 amount = 100e6;
        _mintForAlice(amount);

        // Rescue ALL USDC — only allowed if remainingUSDC >= totalSupply,
        // so rescue 0 (surplus path tested elsewhere); we simulate insolvency
        // by having alice try to redeem MORE than the contract holds.
        // Mint extra xUSD for bob from the reserve side without actually adding USDC
        // is impossible by design. Instead directly transfer USDC out of contract
        // using deal/prank trick: we can't use deal without modifying storage.
        // Use the rescue path to remove surplus then verify — but let's keep it
        // simple: verify the error when contract holds LESS usdc than requested.
        //
        // We top up contract with 50 USDC but alice has 100 xUSD.
        // We do this by minting only 50 for alice through normal path is impossible
        // (would leave her with 50 xUSD). Instead: mint 100 for alice, then have
        // owner rescue 50 of the surplus (totalSupply 100, rescue 50 → remaining 50
        // which equals 50 < 100 → should REVERT with RescueBreaksSolvency).
        // So the only way to get there hermetically:
        // mint 100 xUSD for alice (100 USDC in contract),
        // separately mint 50 MORE USDC directly into contract,
        // rescue 50 → remaining 100 == totalSupply 100 (ok, exactly solvent).
        // then alice tries to redeem 101 → InsufficientUSDCBalance.
        usdc.mint(address(xr), 50e6); // contract now has 150e6 USDC, supply=100e6
        vm.prank(owner);
        xr.rescueERC20(address(usdc), owner, 50e6); // rescue 50, remaining=100 == supply

        // Now attempt redeem of more than available
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                XReserve.InsufficientUSDCBalance.selector,
                uint256(amount),       // available: 100e6
                uint256(amount + 1)    // requested: 100e6 + 1
            )
        );
        xr.redeem(amount + 1);
    }

    function test_RedeemRevertsOnZeroAmount() public {
        vm.prank(alice);
        vm.expectRevert(XReserve.ZeroAmount.selector);
        xr.redeem(0);
    }

    // 8. Redeem is NOT paused by pause()
    function test_RedeemWorksWhenPaused() public {
        uint256 amount = 100e6;
        _mintForAlice(amount);

        vm.prank(owner);
        xr.pause();

        // redeem should still succeed — it has no whenNotPaused modifier
        vm.prank(alice);
        xr.redeem(amount);

        assertEq(xr.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(alice), SEED);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 9. pause / unpause
    // ─────────────────────────────────────────────────────────────────────────

    function test_PauseByOwner() public {
        vm.prank(owner);
        xr.pause();
        assertTrue(xr.paused());
    }

    function test_UnpauseByOwner() public {
        vm.prank(owner);
        xr.pause();
        vm.prank(owner);
        xr.unpause();
        assertFalse(xr.paused());
    }

    function test_PauseRevertsFromNonOwner() public {
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice)
        );
        xr.pause();
    }

    function test_UnpauseRevertsFromNonOwner() public {
        vm.prank(owner);
        xr.pause();

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice)
        );
        xr.unpause();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 10. Reserve rotation: setPendingReserve / acceptReserve
    // ─────────────────────────────────────────────────────────────────────────

    function test_SetPendingReserveByOwner() public {
        vm.prank(owner);
        xr.setPendingReserve(bob);
        assertEq(xr.pendingReserve(), bob);
    }

    function test_SetPendingReserveEmitsReservePending() public {
        vm.prank(owner);
        vm.expectEmit(true, false, false, false, address(xr));
        emit XReserve.ReservePending(bob);
        xr.setPendingReserve(bob);
    }

    function test_SetPendingReserveRevertsOnZeroAddress() public {
        vm.prank(owner);
        vm.expectRevert(XReserve.ZeroAddress.selector);
        xr.setPendingReserve(address(0));
    }

    function test_SetPendingReserveRevertsFromNonOwner() public {
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice)
        );
        xr.setPendingReserve(bob);
    }

    function test_AcceptReserveTwoStepFlow() public {
        // Step 1: owner queues bob as pending reserve.
        vm.prank(owner);
        xr.setPendingReserve(bob);

        // Step 2: bob accepts.
        vm.prank(bob);
        vm.expectEmit(true, false, false, false, address(xr));
        emit XReserve.ReserveSet(bob);
        xr.acceptReserve();

        assertEq(xr.reserve(), bob);
        assertEq(xr.pendingReserve(), address(0));
    }

    function test_AcceptReserveRevertsIfNotPendingReserve() public {
        vm.prank(owner);
        xr.setPendingReserve(bob);

        // alice is not the pending reserve
        vm.prank(alice);
        vm.expectRevert(XReserve.NoPendingReserve.selector);
        xr.acceptReserve();
    }

    function test_AcceptReserveRevertsWithNoPendingReserveSet() public {
        // pendingReserve is zero — any caller should fail
        vm.prank(alice);
        vm.expectRevert(XReserve.NoPendingReserve.selector);
        xr.acceptReserve();
    }

    function test_NewReserveCanMintAfterRotation() public {
        vm.prank(owner);
        xr.setPendingReserve(bob);
        vm.prank(bob);
        xr.acceptReserve();

        uint256 amount = 100e6;
        usdc.mint(bob, amount);
        vm.startPrank(bob);
        usdc.approve(address(xr), amount);
        xr.mintByReserve(alice, amount);
        vm.stopPrank();

        assertEq(xr.balanceOf(alice), amount);
    }

    function test_OldReserveCannotMintAfterRotation() public {
        vm.prank(owner);
        xr.setPendingReserve(bob);
        vm.prank(bob);
        xr.acceptReserve();

        vm.startPrank(reserve);
        usdc.approve(address(xr), 100e6);
        vm.expectRevert(XReserve.NotReserve.selector);
        xr.mintByReserve(alice, 100e6);
        vm.stopPrank();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 11. rescueERC20
    // ─────────────────────────────────────────────────────────────────────────

    function test_RescueNonUSDCToken() public {
        // Seed contract with the other token.
        otherToken.mint(address(xr), 500e18);

        vm.prank(owner);
        xr.rescueERC20(address(otherToken), alice, 500e18);

        assertEq(otherToken.balanceOf(alice), 500e18);
        assertEq(otherToken.balanceOf(address(xr)), 0);
    }

    function test_RescueUSDCSurplus() public {
        // Mint 100 xUSD (100 USDC locked) then donate 50 USDC surplus.
        uint256 mintAmount = 100e6;
        _mintForAlice(mintAmount);
        usdc.mint(address(xr), 50e6); // surplus: contract holds 150, supply=100

        // Rescue only the surplus (50). remaining=100 == supply → OK.
        vm.prank(owner);
        xr.rescueERC20(address(usdc), alice, 50e6);

        assertEq(usdc.balanceOf(alice), SEED - mintAmount + 50e6);
        assertEq(usdc.balanceOf(address(xr)), mintAmount);
    }

    function test_RescueUSDCRevertsIfBreaksSolvency() public {
        uint256 mintAmount = 100e6;
        _mintForAlice(mintAmount);

        // Trying to rescue 1 extra would leave 99e6 < 100e6 supply → solvency breach.
        uint256 rescueAmount = 1;
        uint256 remainingUSDC = mintAmount - rescueAmount;
        uint256 backedSupply  = mintAmount;

        vm.prank(owner);
        vm.expectRevert(
            abi.encodeWithSelector(
                XReserve.RescueBreaksSolvency.selector,
                remainingUSDC,
                backedSupply
            )
        );
        xr.rescueERC20(address(usdc), alice, rescueAmount);
    }

    function test_RescueRevertsOnZeroToAddress() public {
        otherToken.mint(address(xr), 1e18);
        vm.prank(owner);
        vm.expectRevert(XReserve.ZeroAddress.selector);
        xr.rescueERC20(address(otherToken), address(0), 1e18);
    }

    function test_RescueRevertsFromNonOwner() public {
        otherToken.mint(address(xr), 1e18);
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice)
        );
        xr.rescueERC20(address(otherToken), alice, 1e18);
    }

    function test_RescueUSDCRevertsOnInsufficientBalance() public {
        // Contract holds 0 USDC, try to rescue 1.
        vm.prank(owner);
        vm.expectRevert(
            abi.encodeWithSelector(
                XReserve.InsufficientUSDCBalance.selector,
                uint256(0),
                uint256(1)
            )
        );
        xr.rescueERC20(address(usdc), alice, 1);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 12. renounceOwnership reverts
    // ─────────────────────────────────────────────────────────────────────────

    function test_RenounceOwnershipReverts() public {
        vm.prank(owner);
        vm.expectRevert(XReserve.RenounceDisabled.selector);
        xr.renounceOwnership();
    }

    function test_RenounceOwnershipRevertsFromAnyone() public {
        vm.prank(alice);
        vm.expectRevert(XReserve.RenounceDisabled.selector);
        xr.renounceOwnership();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 13. Fuzz: mint amount in [1, 1e12]
    // ─────────────────────────────────────────────────────────────────────────

    function testFuzz_MintAmountOneToOneMapped(uint256 amount) public {
        amount = bound(amount, 1, 1e12);

        usdc.mint(alice, amount);
        uint256 xUSDBalanceBefore = xr.balanceOf(alice);
        uint256 usdcContractBefore = usdc.balanceOf(address(xr));

        vm.startPrank(alice);
        usdc.approve(address(xr), amount);
        xr.mint(amount);
        vm.stopPrank();

        assertEq(xr.balanceOf(alice) - xUSDBalanceBefore,        amount, "xUSD delta mismatch");
        assertEq(usdc.balanceOf(address(xr)) - usdcContractBefore, amount, "USDC delta mismatch");
    }

    function testFuzz_RedeemRestoresUSDC(uint256 amount) public {
        amount = bound(amount, 1, 1e12);

        usdc.mint(alice, amount);
        vm.startPrank(alice);
        usdc.approve(address(xr), amount);
        xr.mint(amount);
        vm.stopPrank();

        uint256 usdcBefore = usdc.balanceOf(alice);
        vm.prank(alice);
        xr.redeem(amount);

        assertEq(usdc.balanceOf(alice) - usdcBefore, amount, "USDC not returned");
        assertEq(xr.balanceOf(alice),                 0,      "xUSD not burned");
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Invariant test contract (separate, so forge targets the handler)
// ─────────────────────────────────────────────────────────────────────────────
contract XReserveInvariantTest is Test {
    XReserve         internal xr;
    MockERC20        internal usdc;
    XReserveHandler  internal handler;

    address internal owner   = makeAddr("owner");
    address internal reserve = makeAddr("reserve");
    address internal alice   = makeAddr("alice");

    function setUp() public {
        usdc = new MockERC20("Mock USDC", "mUSDC", 6);

        vm.prank(owner);
        xr = new XReserve(address(usdc), reserve);

        handler = new XReserveHandler(xr, usdc, owner, reserve, alice);

        // Restrict the fuzzer to only call the handler.
        targetContract(address(handler));
    }

    /// @notice USDC held by the contract must always be >= total xUSD supply.
    function invariant_USDCBalanceCoversSupply() public view {
        assertGe(
            usdc.balanceOf(address(xr)),
            xr.totalSupply(),
            "solvency invariant broken: USDC < totalSupply"
        );
    }

    /// @notice Total supply must equal sum of individual balances (conservation).
    function invariant_TotalSupplyEqualsHandlerUserBalance() public view {
        // In this handler, only `alice` holds xUSD.
        assertEq(
            xr.totalSupply(),
            xr.balanceOf(alice),
            "totalSupply != alice balance"
        );
    }
}
