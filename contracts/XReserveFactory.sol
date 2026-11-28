// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {FxToken} from "./FxToken.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract XReserveFactory is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    error ZeroAddress();
    error ZeroAmount();
    error CurrencyAlreadyExists(string code);
    error CurrencyNotFound(string code);
    error RateNotSet(string code);
    error RateStale(string code, uint256 updatedAt);
    error InsufficientCollateral(uint256 available, uint256 required);
    error NotOracle();
    error NoPendingOracle();
    error RenounceDisabled();
    error RescueBreaksSolvency(uint256 remaining, uint256 totalBacked);
    error RateDeviationTooLarge(string code, uint256 oldRate, uint256 newRate);

    IERC20 public immutable usdc;
    address public oracle;
    address public pendingOracle;

    mapping(string => address) public tokens;
    string[] public currencyCodes;

    mapping(string => uint256) public rates;
    mapping(string => uint256) public rateUpdatedAt;
    mapping(string => uint256) public usdcReserve;

    event CurrencyCreated(string indexed code, address token, string name, string symbol);
    event RateUpdated(string indexed code, uint256 rate, uint256 timestamp);
    event Minted(string indexed code, address indexed user, uint256 usdcIn, uint256 fxOut);
    event Redeemed(string indexed code, address indexed user, uint256 fxIn, uint256 usdcOut);
    event OracleSet(address indexed oracle);
    event OraclePending(address indexed pendingOracle);

    modifier onlyOracle() {
        if (msg.sender != oracle) revert NotOracle();
        _;
    }

    constructor(address _usdc, address _oracle) Ownable(msg.sender) {
        if (_usdc == address(0)) revert ZeroAddress();
        if (_usdc.code.length == 0) revert ZeroAddress();
        if (_oracle == address(0)) revert ZeroAddress();

        usdc = IERC20(_usdc);
        oracle = _oracle;

        emit OracleSet(_oracle);
    }

    function createCurrency(string calldata code, string calldata name, string calldata symbol) external onlyOwner {
        if (tokens[code] != address(0)) revert CurrencyAlreadyExists(code);

        FxToken fxToken = new FxToken(name, symbol);
        tokens[code] = address(fxToken);
        currencyCodes.push(code);

        emit CurrencyCreated(code, address(fxToken), name, symbol);
    }

    function setRate(string calldata code, uint256 rate) external onlyOracle {
        _setRate(code, rate);
    }

    function setRates(string[] calldata codes, uint256[] calldata ratesArr) external onlyOracle {
        if (codes.length != ratesArr.length) revert ZeroAmount();

        for (uint256 i = 0; i < codes.length; ++i) {
            _setRate(codes[i], ratesArr[i]);
        }
    }

    function mint(string calldata code, uint256 usdcAmount) external nonReentrant whenNotPaused {
        address token = tokens[code];
        if (token == address(0)) revert CurrencyNotFound(code);
        if (usdcAmount == 0) revert ZeroAmount();

        // Rate required only for first-deposit bootstrap (sets the initial fx unit scale).
        // Subsequent mints use pro-rata share issuance so rate changes cannot dilute existing holders.
        uint256 supply = IERC20(token).totalSupply();
        uint256 poolUsdc = usdcReserve[code];

        uint256 fxAmount;
        if (supply == 0 || poolUsdc == 0) {
            // Bootstrap: use oracle rate to set initial scale.
            uint256 rate = rates[code];
            if (rate == 0) revert RateNotSet(code);
            uint256 updatedAt = rateUpdatedAt[code];
            if (block.timestamp - updatedAt > 3600) revert RateStale(code, updatedAt);
            fxAmount = (usdcAmount * rate) / 1e6;
        } else {
            // Pro-rata: new depositor gets (usdcAmount / poolUsdc) * supply fxTokens.
            fxAmount = (usdcAmount * supply) / poolUsdc;
        }

        if (fxAmount == 0) revert ZeroAmount();

        usdc.safeTransferFrom(msg.sender, address(this), usdcAmount);
        usdcReserve[code] += usdcAmount;
        FxToken(token).mint(msg.sender, fxAmount);

        emit Minted(code, msg.sender, usdcAmount, fxAmount);
    }

    function redeem(string calldata code, uint256 fxAmount) external nonReentrant {
        address token = tokens[code];
        if (token == address(0)) revert CurrencyNotFound(code);
        if (fxAmount == 0) revert ZeroAmount();

        uint256 supply = IERC20(token).totalSupply();
        if (supply == 0) revert ZeroAmount();

        uint256 poolUsdc = usdcReserve[code];
        uint256 usdcOut = (fxAmount * poolUsdc) / supply;
        if (usdcOut == 0) revert ZeroAmount();

        uint256 available = usdc.balanceOf(address(this));
        if (available < usdcOut) revert InsufficientCollateral(available, usdcOut);

        // CEI: update state before external transfer
        usdcReserve[code] -= usdcOut;
        FxToken(token).burn(msg.sender, fxAmount);
        usdc.safeTransfer(msg.sender, usdcOut);

        emit Redeemed(code, msg.sender, fxAmount, usdcOut);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function setPendingOracle(address newOracle) external onlyOwner {
        if (newOracle == address(0)) revert ZeroAddress();

        pendingOracle = newOracle;
        emit OraclePending(newOracle);
    }

    function acceptOracle() external {
        if (msg.sender != pendingOracle) revert NoPendingOracle();

        oracle = pendingOracle;
        pendingOracle = address(0);

        emit OracleSet(oracle);
    }

    function getCurrencyCodes() external view returns (string[] memory) {
        return currencyCodes;
    }

    function rescueERC20(address token, address to, uint256 amount) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();

        if (token == address(usdc)) {
            uint256 totalBacked = 0;
            uint256 len = currencyCodes.length;
            for (uint256 i = 0; i < len; ++i) {
                totalBacked += usdcReserve[currencyCodes[i]];
            }

            uint256 balance = usdc.balanceOf(address(this));
            uint256 remaining = balance - amount;
            if (remaining < totalBacked) revert RescueBreaksSolvency(remaining, totalBacked);
        }

        IERC20(token).safeTransfer(to, amount);
    }

    function renounceOwnership() public pure override {
        revert RenounceDisabled();
    }

    function _setRate(string memory code, uint256 rate) internal {
        if (tokens[code] == address(0)) revert CurrencyNotFound(code);
        if (rate == 0) revert ZeroAmount();

        uint256 oldRate = rates[code];
        if (oldRate > 0 && (rate > oldRate * 50 || rate * 50 < oldRate)) {
            revert RateDeviationTooLarge(code, oldRate, rate);
        }

        rates[code] = rate;
        rateUpdatedAt[code] = block.timestamp;

        emit RateUpdated(code, rate, block.timestamp);
    }
}
