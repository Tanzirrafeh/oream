// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract XReserve is ERC20, Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    error ZeroAddress();
    error ZeroAmount();
    error NotReserve();
    error NoPendingReserve();
    error RenounceDisabled();
    error InsufficientUSDCBalance(uint256 available, uint256 required);
    error RescueBreaksSolvency(uint256 available, uint256 backedSupply);

    IERC20 public immutable usdc;
    address public reserve;
    address public pendingReserve;

    event Minted(address indexed user, uint256 amount);
    event ReserveMinted(address indexed to, uint256 amount);
    event Redeemed(address indexed user, uint256 xUSDAmount, uint256 usdcAmount);
    event ReserveSet(address indexed newReserve);
    event ReservePending(address indexed pendingReserve);

    modifier onlyReserve() {
        if (msg.sender != reserve) revert NotReserve();
        _;
    }

    constructor(address _usdc, address _reserve) ERC20("xUSD", "xUSD") Ownable(msg.sender) {
        if (_usdc == address(0)) revert ZeroAddress();
        if (_reserve == address(0)) revert ZeroAddress();

        usdc = IERC20(_usdc);
        reserve = _reserve;

        emit ReserveSet(_reserve);
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(uint256 amount) external nonReentrant whenNotPaused {
        if (amount == 0) revert ZeroAmount();

        usdc.safeTransferFrom(msg.sender, address(this), amount);
        _mint(msg.sender, amount);

        emit Minted(msg.sender, amount);
    }

    /// @notice Reserve address mints xUSD by depositing USDC collateral on behalf of `to`.
    function mintByReserve(address to, uint256 amount) external nonReentrant whenNotPaused onlyReserve {
        if (to == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();

        usdc.safeTransferFrom(msg.sender, address(this), amount);
        _mint(to, amount);

        emit ReserveMinted(to, amount);
    }

    function redeem(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();

        uint256 usdcBalance = usdc.balanceOf(address(this));
        if (usdcBalance < amount) revert InsufficientUSDCBalance(usdcBalance, amount);

        _burn(msg.sender, amount);
        usdc.safeTransfer(msg.sender, amount);

        emit Redeemed(msg.sender, amount, amount);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function setPendingReserve(address newReserve) external onlyOwner {
        if (newReserve == address(0)) revert ZeroAddress();

        pendingReserve = newReserve;
        emit ReservePending(newReserve);
    }

    function acceptReserve() external {
        if (msg.sender != pendingReserve) revert NoPendingReserve();

        reserve = pendingReserve;
        pendingReserve = address(0);

        emit ReserveSet(reserve);
    }

    function rescueERC20(address token, address to, uint256 amount) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();

        if (token == address(usdc)) {
            uint256 usdcBalance = usdc.balanceOf(address(this));
            if (usdcBalance < amount) revert InsufficientUSDCBalance(usdcBalance, amount);

            uint256 remainingUSDC = usdcBalance - amount;
            uint256 backedSupply = totalSupply();
            if (remainingUSDC < backedSupply) revert RescueBreaksSolvency(remainingUSDC, backedSupply);
        }

        IERC20(token).safeTransfer(to, amount);
    }

    function renounceOwnership() public pure override {
        revert RenounceDisabled();
    }
}
