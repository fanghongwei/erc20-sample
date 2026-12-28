// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {ERC20Upgradeable} from "@openzeppelin/contracts-upgradeable/token/ERC20/ERC20Upgradeable.sol";
import {LibDiamond} from "../libraries/LibDiamond.sol";

/// @title ERC20 facet
/// @notice OpenZeppelin's upgradeable ERC20 keeps its state in an ERC-7201 namespace,
/// so it cannot collide with the diamond's own storage.
contract ERC20Facet is ERC20Upgradeable {
    constructor() {
        _disableInitializers();
    }

    function mint(address to, uint256 amount) external {
        LibDiamond.checkOwner();
        _mint(to, amount);
    }

    function version() external pure virtual returns (uint256) {
        return 1;
    }
}
