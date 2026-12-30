// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {LibDiamond} from "../../libraries/LibDiamond.sol";
import {LibCounter} from "../libraries/LibCounter.sol";
import {CounterFacet} from "./CounterFacet.sol";

/// @title Upgraded counter facet
/// @notice Reuses the same storage namespace and adds incrementBy.
contract CounterFacetV2 is CounterFacet {
    function incrementBy(uint256 amount) external {
        LibDiamond.checkOwner();
        LibCounter.CounterStorage storage cs = LibCounter.counterStorage();
        cs.count += amount;
        emit Incremented(cs.count);
    }
}
