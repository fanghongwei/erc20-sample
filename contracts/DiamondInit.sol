// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {ERC20Upgradeable} from "@openzeppelin/contracts-upgradeable/token/ERC20/ERC20Upgradeable.sol";

/// @title One-time initializer
/// @notice Called with delegatecall from diamondCut, so it writes into the diamond's storage.
contract DiamondInit is ERC20Upgradeable {
    constructor() {
        _disableInitializers();
    }

    function init(string calldata name_, string calldata symbol_, address recipient, uint256 initialSupply)
        external
        initializer
    {
        __ERC20_init(name_, symbol_);
        if (initialSupply > 0) {
            _mint(recipient, initialSupply);
        }
    }
}
