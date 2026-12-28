// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IDiamondCut} from "../interfaces/IDiamondCut.sol";
import {LibDiamond} from "../libraries/LibDiamond.sol";

/// @notice Lets the diamond owner add, replace, or remove functions.
contract DiamondCutFacet is IDiamondCut {
    function diamondCut(FacetCut[] calldata _diamondCut, address _init, bytes calldata _calldata) external override {
        LibDiamond.checkOwner();
        LibDiamond.diamondCut(_diamondCut, _init, _calldata);
    }
}
