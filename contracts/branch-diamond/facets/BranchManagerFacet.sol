// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Address} from "@openzeppelin/contracts/utils/Address.sol";
import {EnumerableSet} from "@openzeppelin/contracts/utils/structs/EnumerableSet.sol";
import {Diamond} from "../../Diamond.sol";
import {DiamondCutFacet} from "../../facets/DiamondCutFacet.sol";
import {IDiamondCut} from "../../interfaces/IDiamondCut.sol";
import {LibDiamond} from "../../libraries/LibDiamond.sol";
import {LibBranchManager} from "../libraries/LibBranchManager.sol";
import {BranchDiamondLoupeFacet} from "./BranchDiamondLoupeFacet.sol";
import {CounterFacet} from "./CounterFacet.sol";

/// @title Creates and manages branch diamonds from the main diamond
contract BranchManagerFacet {
    using EnumerableSet for EnumerableSet.AddressSet;

    // Immutables live in this facet's bytecode, so they take no storage in the diamond.
    address public immutable branchCutFacet;
    address public immutable branchLoupeFacet;
    address public immutable branchCounterFacet;

    event BranchCreated(address indexed branch);

    error UnknownBranch(address branch);

    constructor(address cutFacet, address loupeFacet, address counterFacet) {
        _requireCode(cutFacet);
        _requireCode(loupeFacet);
        _requireCode(counterFacet);
        branchCutFacet = cutFacet;
        branchLoupeFacet = loupeFacet;
        branchCounterFacet = counterFacet;
    }

    /// @notice Deploys a new branch diamond owned by this main diamond.
    function createBranch() external returns (address branch) {
        LibDiamond.checkOwner();
        branch = address(new Diamond(address(this), _branchCuts(), address(0), ""));
        LibBranchManager.branchManagerStorage().branches.add(branch);
        emit BranchCreated(branch);
    }

    function branches() external view returns (address[] memory) {
        return LibBranchManager.branchManagerStorage().branches.values();
    }

    function branchCount() external view returns (uint256) {
        return LibBranchManager.branchManagerStorage().branches.length();
    }

    function isBranch(address branch) external view returns (bool) {
        return LibBranchManager.branchManagerStorage().branches.contains(branch);
    }

    /// @notice Increments a branch's counter with a normal external call.
    function incrementBranch(address branch) external {
        LibDiamond.checkOwner();
        _requireBranch(branch);
        CounterFacet(branch).increment();
    }

    function counterOf(address branch) external view returns (uint256) {
        _requireBranch(branch);
        return CounterFacet(branch).count();
    }

    /// @notice Forwards any call to a branch, such as a function added by an upgrade.
    function callBranch(address branch, bytes calldata data) external returns (bytes memory) {
        LibDiamond.checkOwner();
        _requireBranch(branch);
        return Address.functionCall(branch, data);
    }

    /// @notice Adds, replaces, or removes functions on one branch.
    function upgradeBranch(
        address branch,
        IDiamondCut.FacetCut[] calldata cuts,
        address init,
        bytes calldata initData
    ) external {
        LibDiamond.checkOwner();
        _requireBranch(branch);
        IDiamondCut(branch).diamondCut(cuts, init, initData);
    }

    function _branchCuts() private view returns (IDiamondCut.FacetCut[] memory cuts) {
        bytes4[] memory cutSelectors = new bytes4[](1);
        cutSelectors[0] = DiamondCutFacet.diamondCut.selector;

        bytes4[] memory loupeSelectors = new bytes4[](5);
        loupeSelectors[0] = BranchDiamondLoupeFacet.facets.selector;
        loupeSelectors[1] = BranchDiamondLoupeFacet.facetFunctionSelectors.selector;
        loupeSelectors[2] = BranchDiamondLoupeFacet.facetAddresses.selector;
        loupeSelectors[3] = BranchDiamondLoupeFacet.facetAddress.selector;
        loupeSelectors[4] = BranchDiamondLoupeFacet.supportsInterface.selector;

        bytes4[] memory counterSelectors = new bytes4[](2);
        counterSelectors[0] = CounterFacet.increment.selector;
        counterSelectors[1] = CounterFacet.count.selector;

        cuts = new IDiamondCut.FacetCut[](3);
        cuts[0] = IDiamondCut.FacetCut(branchCutFacet, IDiamondCut.FacetCutAction.Add, cutSelectors);
        cuts[1] = IDiamondCut.FacetCut(branchLoupeFacet, IDiamondCut.FacetCutAction.Add, loupeSelectors);
        cuts[2] = IDiamondCut.FacetCut(branchCounterFacet, IDiamondCut.FacetCutAction.Add, counterSelectors);
    }

    function _requireBranch(address branch) private view {
        if (!LibBranchManager.branchManagerStorage().branches.contains(branch)) revert UnknownBranch(branch);
    }

    function _requireCode(address facet) private view {
        if (facet.code.length == 0) revert LibDiamond.NoCodeAtFacet(facet);
    }
}
