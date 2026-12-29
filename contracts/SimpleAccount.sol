// SPDX-License-Identifier: GPL-3.0
pragma solidity ^0.8.23;
import "@account-abstraction/contracts/core/BaseAccount.sol";
import "@account-abstraction/contracts/core/Helpers.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

contract SimpleAccount is BaseAccount {
    IEntryPoint private immutable ep;
    address public immutable owner;
    constructor(IEntryPoint entryPoint_, address owner_) {
        require(address(entryPoint_) != address(0) && owner_ != address(0), "zero address");
        ep = entryPoint_; owner = owner_;
    }
    receive() external payable {}
    function entryPoint() public view override returns (IEntryPoint) { return ep; }
    modifier authorized() { require(msg.sender == owner || msg.sender == address(ep), "unauthorized"); _; }
    function execute(address target, uint256 value, bytes calldata data) external authorized { _call(target, value, data); }
    function executeBatch(address[] calldata targets, uint256[] calldata values, bytes[] calldata data) external authorized {
        require(targets.length > 0 && targets.length == values.length && targets.length == data.length, "invalid batch");
        for (uint256 i; i < targets.length; ++i) _call(targets[i], values[i], data[i]);
    }
    function _call(address target, uint256 value, bytes calldata data) private {
        (bool ok, bytes memory result) = target.call{value:value}(data);
        if (!ok) assembly { revert(add(result, 32), mload(result)) }
    }
    function _validateSignature(PackedUserOperation calldata op, bytes32 hash) internal view override returns (uint256) {
        (address recovered, ECDSA.RecoverError error,) = ECDSA.tryRecover(MessageHashUtils.toEthSignedMessageHash(hash), op.signature);
        return error == ECDSA.RecoverError.NoError && recovered == owner ? SIG_VALIDATION_SUCCESS : SIG_VALIDATION_FAILED;
    }
}
