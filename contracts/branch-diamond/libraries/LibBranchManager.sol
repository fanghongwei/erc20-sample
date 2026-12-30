// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {EnumerableSet} from "@openzeppelin/contracts/utils/structs/EnumerableSet.sol";

/// @title Storage for the branches created by the main diamond
library LibBranchManager {
    // keccak256(abi.encode(uint256(keccak256("branchdiamond.storage.BranchManager")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 internal constant BRANCH_MANAGER_STORAGE_POSITION =
        0x48c1ba5c09eeb61fe2f90bfa098eb079e825d777fac9edabe2e70b653d643400;

    /// @custom:storage-location erc7201:branchdiamond.storage.BranchManager
    struct BranchManagerStorage {
        EnumerableSet.AddressSet branches;
    }

    function branchManagerStorage() internal pure returns (BranchManagerStorage storage bs) {
        bytes32 position = BRANCH_MANAGER_STORAGE_POSITION;
        assembly {
            bs.slot := position
        }
    }
}
