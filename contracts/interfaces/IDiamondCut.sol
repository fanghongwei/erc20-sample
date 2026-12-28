// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

/// @title EIP-2535 diamondCut interface
interface IDiamondCut {
    enum FacetCutAction {
        Add,
        Replace,
        Remove
    }

    struct FacetCut {
        address facetAddress;
        FacetCutAction action;
        bytes4[] functionSelectors;
    }

    event DiamondCut(FacetCut[] _diamondCut, address _init, bytes _calldata);

    /// @notice Add, replace, or remove functions on the diamond.
    /// @param _init Optional contract to delegatecall after the cut, for initialization.
    function diamondCut(FacetCut[] calldata _diamondCut, address _init, bytes calldata _calldata) external;
}
