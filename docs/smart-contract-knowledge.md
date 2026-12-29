# Smart contract knowledge

A summary of questions and answers about the Besu test environment, Solidity and OpenZeppelin versions, and diamond contracts.

## Besu test environment

### How is the Besu test environment set up?

| Setting | Value |
| --- | --- |
| Besu version | 26.12.1 |
| Consensus | QBFT with a single validator |
| Chain ID | `1337` |
| RPC | `http://127.0.0.1:8545` on the cloud machine |
| EVM version | Osaka |
| Gas price | 0 (`zeroBaseFee` and `--min-gas-price=0`) |
| Block time | 2 seconds |
| Block gas limit | 60,000,000 |
| Per-transaction gas cap | 16,777,216 |

See [Running it](../README.md#running-it) in the project README for how to deploy to this network.

### Can I query the cloud RPC from my local machine?

The cloud RPC is internal to the cloud machine. To run `curl` locally, run Besu on your local machine.

### Who can deploy contracts when the gas price is zero?

Anyone with RPC access can deploy contracts. Use account permissioning to restrict who can deploy.

## EVM versions

### How do I check which EVM version Besu is running?

- Read the fork entries in the genesis file.
- Call `admin_nodeInfo`, which needs the `ADMIN` RPC API, and read `result.activeFork`. The fork schedule is in `result.protocols.eth.config`.

```bash
curl -s -X POST -H 'Content-Type: application/json' \
  --data '{"jsonrpc":"2.0","id":1,"method":"admin_nodeInfo","params":[]}' \
  http://127.0.0.1:8545
```

`eth_config` lists the available precompiles and does not name the fork.

### Which EVM version does each Solidity compiler use by default?

| Solidity | Default EVM | Targets added |
| --- | --- | --- |
| 0.8.20–0.8.24 | `shanghai` | `cancun` in 0.8.24 |
| 0.8.25–0.8.29 | `cancun` | `prague` in 0.8.27, `osaka` in 0.8.29 |
| 0.8.30 | `prague` | |
| 0.8.31–0.9.0 | `osaka` | `@future` in 0.8.35, `amsterdam` (experimental) in 0.8.36 |

## OpenZeppelin

### What is the minimum Solidity version for the full OpenZeppelin library?

| OpenZeppelin | Minimum Solidity |
| --- | --- |
| 4.x | 0.8.x |
| 5.0.x | 0.8.20 |
| 5.1–5.3 | 0.8.24 |
| 5.4–5.6 | 0.8.26 |
| 5.7.0 | 0.8.27 |

- OpenZeppelin 5.1 and later need the `cancun` EVM version or later.
- On `shanghai`, the newest usable release is 5.0.x.
- OpenZeppelin 5.4.0 works with Solidity 0.8.26–0.8.39.
- No OpenZeppelin release supports Solidity 0.9.0 yet.

### How do I upgrade OpenZeppelin after Cancun?

1. Confirm that `cancunTime` is active on the chain.
2. Set `evmVersion` to `cancun` and choose a supported compiler version.
3. Update the OpenZeppelin dependency.
4. Check the OpenZeppelin changelog.
5. Test the contracts.
6. Redeploy the contracts or upgrade them.

For a diamond, the proxy stays in place. Replace the facets with `diamondCut` and keep the existing storage layout.

## Diamond contracts

### Where is the ERC20 diamond example?

The [ERC20 diamond project](../README.md) is in this repository. It uses Solidity 0.8.39, OpenZeppelin 5.7.0, and Hardhat.

### How does `LibDiamond` store its data?

`LibDiamond` uses an ERC-7201 `DiamondStorage` struct with `owner`, `selectorToFacet`, `facetSelectors`, and `facets`. The `diamondStorage()` function returns that struct.

### How do custom errors work?

A custom error such as `NotOwner(address caller)` is raised with `revert`, for example `revert NotOwner(msg.sender);`. Custom errors cost less gas than `require` with a string message.

### Can multiple storage namespaces exist in one diamond?

Yes. Multiple storage namespaces share the diamond's storage, and each one sits at its own slot.

### How do I add a new storage library?

1. Pick a unique namespace ID.
2. Compute its fixed storage slot with the ERC-7201 formula:

   ```solidity
   keccak256(abi.encode(uint256(keccak256(id)) - 1)) & ~bytes32(uint256(0xff))
   ```

3. When the struct changes later, only append new fields to the end.

Only facets that import the library use it. The diamond itself stores the data, because it runs each facet with `delegatecall`.

### How should I understand `CounterStorage`?

`CounterStorage` is a struct layout that holds `count`. `counterStorage()` locates that struct at `COUNTER_STORAGE_POSITION` in the diamond's storage. `LibCounter.counterStorage().count += 1` updates that value, and all facets on the same diamond share it.

Example (illustrative only, not part of the ERC20 diamond project):

```solidity
library LibCounter {
    // keccak256(abi.encode(uint256(keccak256("erc20diamond.storage.Counter")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 internal constant COUNTER_STORAGE_POSITION =
        0x82637084445b572a5847dd8bd745fcfcf2c60a3c1c255719d506ce15e4619d00;

    /// @custom:storage-location erc7201:erc20diamond.storage.Counter
    struct CounterStorage {
        uint256 count;
    }

    function counterStorage() internal pure returns (CounterStorage storage cs) {
        bytes32 position = COUNTER_STORAGE_POSITION;
        assembly {
            cs.slot := position
        }
    }
}
```

### Does every storage namespace have a similar function?

Yes. Each namespace usually has its own accessor function, such as `diamondStorage()`, `counterStorage()`, and OpenZeppelin's `_getERC20Storage()`.

### How does the diamond know when a facet is added or updated?

The owner calls `diamondCut`, which records the facet for each selector in `selectorToFacet`. Later calls to the diamond look up their selector there to find the facet.

### Does every deployment need to call `diamondCut`?

Every facet must be registered. The `Diamond` constructor registers the initial facets. Later additions or upgrades need `diamondCut`, and one call can cover several facets.

### How does the deployment script register and upgrade facets?

`scripts/deploy.js` calls `deployDiamond()` in `scripts/diamond.js`. `deployDiamond()` builds `Add` cuts with the selectors from `selectorsOf()` and passes those cuts to the `Diamond` constructor. To upgrade, `upgradeToV2()` calls `diamondCut` with a `Replace` cut for the existing selectors and an `Add` cut for `burn`.

### Does the same facet get a different address if it is deployed twice?

Yes. A normal `CREATE` address comes from the deployer's address and nonce.

### Can only facets be upgraded in the diamond pattern?

Yes. The `Diamond` keeps its code, address, and data. Facets are added, replaced, or removed.
