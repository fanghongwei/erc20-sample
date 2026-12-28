// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {ERC20Facet} from "./ERC20Facet.sol";

/// @title Upgraded ERC20 facet
/// @notice Reuses the same storage namespace and adds a burn function.
contract ERC20FacetV2 is ERC20Facet {
    function burn(uint256 amount) external {
        _burn(_msgSender(), amount);
    }

    function version() external pure override returns (uint256) {
        return 2;
    }
}
