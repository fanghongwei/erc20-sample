// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {LibDiamond} from "../libraries/LibDiamond.sol";

/// @notice Exposes and transfers ownership of the diamond.
contract OwnershipFacet {
    function owner() external view returns (address) {
        return LibDiamond.owner();
    }

    function transferOwnership(address newOwner) external {
        LibDiamond.checkOwner();
        LibDiamond.setOwner(newOwner);
    }
}
