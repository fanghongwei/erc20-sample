// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

/// @title Storage for the counter facets
/// @notice Each branch diamond keeps its own copy of this struct.
library LibCounter {
    // keccak256(abi.encode(uint256(keccak256("branchdiamond.storage.Counter")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 internal constant COUNTER_STORAGE_POSITION =
        0x875e2894393c53e64efa51f6caf45c95687c6e2858fd6c458097e30b36f3ee00;

    /// @custom:storage-location erc7201:branchdiamond.storage.Counter
    struct CounterStorage {
        uint256 count;
    }

    function counterStorage() internal pure returns (CounterStorage storage cs) {
        bytes32 position = COUNTER_STORAGE_POSITION;
        assembly {
            cs.slot := position
        }
    }
}
