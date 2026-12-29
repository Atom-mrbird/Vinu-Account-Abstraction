// SPDX-License-Identifier: GPL-3.0
pragma solidity ^0.8.23;
import "@account-abstraction/contracts/core/BasePaymaster.sol";

/// Demo policy reserves each operation's maximum cost against a lifetime budget.
/// Reservation is intentionally conservative and is not refunded for unused gas.
contract SponsorPaymaster is BasePaymaster {
    mapping(address => bool) public allowedAccount;
    uint256 public maxCostPerOp;
    uint256 public budget;
    uint256 public reserved;
    event AccountPermission(address indexed account, bool allowed);
    event BudgetChanged(uint256 amount);
    constructor(IEntryPoint ep, uint256 cap, uint256 budget_) BasePaymaster(ep) {
        require(cap > 0 && budget_ >= cap, "invalid budget");
        maxCostPerOp = cap;
        budget = budget_;
    }
    function setAllowedAccount(address account, bool allowed) external onlyOwner {
        allowedAccount[account] = allowed; emit AccountPermission(account, allowed);
    }
    function setMaxCostPerOp(uint256 cap) external onlyOwner { require(cap > 0, "zero cap"); maxCostPerOp = cap; }
    function setBudget(uint256 amount) external onlyOwner { require(amount >= reserved, "below reserved"); budget = amount; emit BudgetChanged(amount); }
    function _validatePaymasterUserOp(PackedUserOperation calldata op, bytes32, uint256 maxCost)
        internal override returns (bytes memory, uint256) {
        require(allowedAccount[op.sender], "account not allowed");
        require(maxCost <= maxCostPerOp, "cost exceeds cap");
        require(maxCost <= budget - reserved, "budget exhausted");
        reserved += maxCost;
        return ("", 0);
    }
}
