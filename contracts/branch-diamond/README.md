# Branch diamond

A sample that uses the diamond pattern without a token. One main diamond creates and manages several branch diamonds, and each branch keeps its own counter.

## Layout

```
contracts/branch-diamond/
  facets/
    BranchManagerFacet.sol       Creates, calls, and upgrades branches
    BranchDiamondLoupeFacet.sol  Lists facets and selectors, plus ERC-165
    CounterFacet.sol             increment() and count()
    CounterFacetV2.sol           Upgrade that adds incrementBy()
  libraries/
    LibBranchManager.sol         ERC-7201 storage for the list of branches
    LibCounter.sol               ERC-7201 storage for a branch's count
```

The sample reuses `Diamond`, `LibDiamond`, `IDiamondCut`, `IDiamondLoupe`, and `DiamondCutFacet` from the rest of the project. `BranchDiamondLoupeFacet` replaces `DiamondLoupeFacet` and reports only the ERC-165 and diamond interfaces in `supportsInterface`.

## How it works

- The main diamond has `DiamondCutFacet`, `BranchDiamondLoupeFacet`, and `BranchManagerFacet`.
- `createBranch()` deploys a new `Diamond` whose owner is the main diamond and records it in `branchdiamond.storage.BranchManager`.
- Every branch starts with the same `DiamondCutFacet`, `BranchDiamondLoupeFacet`, and `CounterFacet` addresses. `BranchManagerFacet` holds those addresses as immutables in its bytecode.
- `incrementBranch()` and `counterOf()` reach a branch with a normal external call. The branch then runs `CounterFacet` against its own storage in `branchdiamond.storage.Counter`, so two branches have separate counts.
- `upgradeBranch()` calls `diamondCut` on one branch. `callBranch()` forwards any other call to a branch, such as `incrementBy()` after an upgrade to `CounterFacetV2`.

Only the main diamond's owner can create, change, or upgrade branches.

## Running the tests

```bash
npx hardhat test test/branch-diamond/BranchDiamond.js
```
