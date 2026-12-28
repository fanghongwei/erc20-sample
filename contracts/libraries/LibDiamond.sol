// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Address} from "@openzeppelin/contracts/utils/Address.sol";
import {EnumerableSet} from "@openzeppelin/contracts/utils/structs/EnumerableSet.sol";
import {IDiamondCut} from "../interfaces/IDiamondCut.sol";

/// @title Shared diamond storage and the logic behind diamondCut
library LibDiamond {
    using EnumerableSet for EnumerableSet.AddressSet;
    using EnumerableSet for EnumerableSet.Bytes4Set;

    // keccak256(abi.encode(uint256(keccak256("erc20diamond.storage.Diamond")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 internal constant DIAMOND_STORAGE_POSITION =
        0xd67a9f8689db9b3fbba69b7b1030b9bffdf76d5c88c0a995eefdee04e5896800;

    /// @custom:storage-location erc7201:erc20diamond.storage.Diamond
    struct DiamondStorage {
        address owner;
        // Function selector => facet that implements it
        mapping(bytes4 selector => address facet) selectorToFacet;
        // Facet => the selectors routed to it
        mapping(address facet => EnumerableSet.Bytes4Set selectors) facetSelectors;
        EnumerableSet.AddressSet facets;
    }

    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    error NotOwner(address caller);
    error ZeroAddressOwner();
    error EmptyCut();
    error EmptySelectors();
    error NoCodeAtFacet(address facet);
    error FunctionAlreadyExists(bytes4 selector);
    error FunctionDoesNotExist(bytes4 selector);
    error SameFacetReplacement(bytes4 selector);
    error RemoveRequiresZeroAddress(address facet);

    function diamondStorage() internal pure returns (DiamondStorage storage ds) {
        bytes32 position = DIAMOND_STORAGE_POSITION;
        assembly {
            ds.slot := position
        }
    }

    function owner() internal view returns (address) {
        return diamondStorage().owner;
    }

    function setOwner(address newOwner) internal {
        if (newOwner == address(0)) revert ZeroAddressOwner();
        DiamondStorage storage ds = diamondStorage();
        emit OwnershipTransferred(ds.owner, newOwner);
        ds.owner = newOwner;
    }

    function checkOwner() internal view {
        if (msg.sender != diamondStorage().owner) revert NotOwner(msg.sender);
    }

    function diamondCut(IDiamondCut.FacetCut[] memory cuts, address init, bytes memory initData) internal {
        if (cuts.length == 0) revert EmptyCut();

        DiamondStorage storage ds = diamondStorage();
        for (uint256 i = 0; i < cuts.length; i++) {
            IDiamondCut.FacetCut memory cut = cuts[i];
            if (cut.functionSelectors.length == 0) revert EmptySelectors();

            if (cut.action == IDiamondCut.FacetCutAction.Remove) {
                if (cut.facetAddress != address(0)) revert RemoveRequiresZeroAddress(cut.facetAddress);
                for (uint256 j = 0; j < cut.functionSelectors.length; j++) {
                    _remove(ds, cut.functionSelectors[j]);
                }
                continue;
            }

            if (cut.facetAddress.code.length == 0) revert NoCodeAtFacet(cut.facetAddress);
            for (uint256 j = 0; j < cut.functionSelectors.length; j++) {
                bytes4 selector = cut.functionSelectors[j];
                address current = ds.selectorToFacet[selector];

                if (cut.action == IDiamondCut.FacetCutAction.Add) {
                    if (current != address(0)) revert FunctionAlreadyExists(selector);
                } else {
                    if (current == address(0)) revert FunctionDoesNotExist(selector);
                    if (current == cut.facetAddress) revert SameFacetReplacement(selector);
                    _remove(ds, selector);
                }

                ds.selectorToFacet[selector] = cut.facetAddress;
                ds.facetSelectors[cut.facetAddress].add(selector);
                ds.facets.add(cut.facetAddress);
            }
        }

        emit IDiamondCut.DiamondCut(cuts, init, initData);

        if (init != address(0)) {
            Address.functionDelegateCall(init, initData);
        }
    }

    function selectorsOf(address facet) internal view returns (bytes4[] memory) {
        return diamondStorage().facetSelectors[facet].values();
    }

    function facetAddresses() internal view returns (address[] memory) {
        return diamondStorage().facets.values();
    }

    function _remove(DiamondStorage storage ds, bytes4 selector) private {
        address facet = ds.selectorToFacet[selector];
        if (facet == address(0)) revert FunctionDoesNotExist(selector);

        delete ds.selectorToFacet[selector];
        EnumerableSet.Bytes4Set storage selectors = ds.facetSelectors[facet];
        selectors.remove(selector);
        if (selectors.length() == 0) {
            ds.facets.remove(facet);
        }
    }
}
