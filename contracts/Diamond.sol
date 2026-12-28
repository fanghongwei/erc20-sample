// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IDiamondCut} from "./interfaces/IDiamondCut.sol";
import {LibDiamond} from "./libraries/LibDiamond.sol";

/// @title The diamond proxy
/// @notice Holds all state and forwards each call to the facet registered for that function selector.
contract Diamond {
    error FunctionNotFound(bytes4 selector);

    constructor(address owner_, IDiamondCut.FacetCut[] memory cuts, address init, bytes memory initData) {
        LibDiamond.setOwner(owner_);
        LibDiamond.diamondCut(cuts, init, initData);
    }

    fallback() external {
        address facet = LibDiamond.diamondStorage().selectorToFacet[msg.sig];
        if (facet == address(0)) revert FunctionNotFound(msg.sig);

        // Run the facet's code against this contract's storage.
        assembly {
            calldatacopy(0, 0, calldatasize())
            let success := delegatecall(gas(), facet, 0, calldatasize(), 0, 0)
            returndatacopy(0, 0, returndatasize())
            switch success
            case 0 {
                revert(0, returndatasize())
            }
            default {
                return(0, returndatasize())
            }
        }
    }
}
