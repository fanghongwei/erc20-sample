# ERC20 diamond

A small learning project that puts an OpenZeppelin ERC20 token inside an [EIP-2535](https://eips.ethereum.org/EIPS/eip-2535) diamond. It is meant for study and has not been audited.

| Tool | Version |
| --- | --- |
| Solidity | 0.8.39, `evmVersion: osaka` |
| `@openzeppelin/contracts` | 5.7.0 |
| `@openzeppelin/contracts-upgradeable` | 5.7.0 |
| Hardhat | 3.25.0 |

## How it works

The `Diamond` contract is the one address users call. It stores all the state. Its `fallback` reads the function selector of each call and runs the matching facet's code with `delegatecall`, so the facet reads and writes the diamond's storage.

## Contract layout

```
contracts/
  Diamond.sol                 Proxy that routes calls to facets
  DiamondInit.sol             One-time token setup, run through delegatecall
  interfaces/
    IDiamondCut.sol           EIP-2535 diamondCut
    IDiamondLoupe.sol         EIP-2535 diamondLoupe
  libraries/
    LibDiamond.sol            Diamond storage, ownership, and cut logic
  facets/
    DiamondCutFacet.sol       Owner-only add, replace, and remove of functions
    DiamondLoupeFacet.sol     Lists facets and selectors, plus ERC-165
    OwnershipFacet.sol        owner() and transferOwnership()
    ERC20Facet.sol            OpenZeppelin ERC20 with owner-only mint()
    ERC20FacetV2.sol          Upgrade that adds burn()
scripts/
  diamond.js                  Shared deploy and upgrade helpers
  deploy.js                   Deploys a new diamond
  demo.js                     Deploys, transfers, and upgrades
test/
  Diamond.js                  Mocha tests
```

## Storage

Every piece of state lives in its own ERC-7201 namespace, so facets cannot overwrite each other:

- `LibDiamond` uses `erc20diamond.storage.Diamond` for the owner and the selector-to-facet map.
- `ERC20Facet` inherits `ERC20Upgradeable` from `@openzeppelin/contracts-upgradeable`, which stores balances in `openzeppelin.storage.ERC20`. The plain `ERC20` in `@openzeppelin/contracts` uses ordinary storage starting at slot 0, which is why this project uses the upgradeable variant.

Facets declare no ordinary state variables. The diamond's constructor installs the facets and then delegatecalls `DiamondInit.init` to set the token name, symbol, and initial supply of 1,000,000 DMT.

## Running it

You need Node.js 22.13 or later. From the repository root, run:

```bash
npm ci
npm test
```

The tests run on Hardhat's built-in simulated network, which is also set to `osaka`. The compiler prints warnings about the name `at` inside OpenZeppelin's `EnumerableSet`; these are harmless.

To use a local Besu test network (chain ID `1337`, Osaka fork, funded with the public Besu test accounts), start Besu and then run:

```bash
npm run deploy   # deploy a diamond and print its addresses
npm run demo     # deploy, transfer 250 DMT, upgrade to ERC20FacetV2, and burn 50 DMT
```

Both commands connect to `http://127.0.0.1:8545` with the public Besu test keys. Set `BESU_RPC_URL` to use another endpoint, or `PRIVATE_KEY` to deploy from a different account. The demo needs the two default accounts.

Set `VAULT_URL` to sign deployments through a vault instead of a local key. `scripts/vault-signer.js` is a placeholder: it does not hold a private key. When `VAULT_URL` is unset, the deploy and demo scripts keep the current signer.

| Variable | Meaning |
| --- | --- |
| `VAULT_URL` | Base URL of the vault. The signer posts to `${VAULT_URL}/sign`. |
| `SIGNER_ADDRESS` | Address the vault signs for. Required when `VAULT_URL` is set. |

`signTransaction` sends the unsigned transaction and expects the vault to return the signed one:

```http
POST /sign
Content-Type: application/json

{ "transaction": "<unsigned serialized transaction>" }
```

```json
{ "signedTransaction": "<signed serialized transaction>" }
```

`signMessage` and `signTypedData` are not implemented and throw an error. The account at `SIGNER_ADDRESS` must be able to pay for the deployment. With `VAULT_URL` set, the demo still needs a second local account to receive the transfer and burn tokens.

## Upgrading a facet

`upgradeToV2` in `scripts/diamond.js` sends one `diamondCut` call that replaces the existing ERC20 selectors with `ERC20FacetV2` and adds the new `burn` selector. Balances stay in place because both facets use the same storage namespace.
