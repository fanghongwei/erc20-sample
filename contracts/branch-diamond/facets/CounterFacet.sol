// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {LibDiamond} from "../../libraries/LibDiamond.sol";
import {LibCounter} from "../libraries/LibCounter.sol";

/// @title Counter facet shared by every branch diamond
contract CounterFacet {
    event Incremented(uint256 count);

    /// @notice Only the branch owner, which is the main diamond, can increment.
    function increment() external {
        LibDiamond.checkOwner();
        LibCounter.CounterStorage storage cs = LibCounter.counterStorage();
        cs.count += 1;
        emit Incremented(cs.count);
    }

    function count() external view returns (uint256) {
        return LibCounter.counterStorage().count;
    }
}
