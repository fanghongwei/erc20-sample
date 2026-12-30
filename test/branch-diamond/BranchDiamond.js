import { expect } from "chai";
import { network } from "hardhat";
import { FacetCutAction, selectorsOf } from "../../scripts/diamond.js";

const { ethers, networkHelpers } = await network.create();

const DIAMOND_STORAGE_POSITION = "0xd67a9f8689db9b3fbba69b7b1030b9bffdf76d5c88c0a995eefdee04e5896800";
const COUNTER_STORAGE_POSITION = "0x875e2894393c53e64efa51f6caf45c95687c6e2858fd6c458097e30b36f3ee00";

async function deploy(name, args = []) {
  const contract = await ethers.deployContract(name, args);
  await contract.waitForDeployment();
  return contract;
}

async function fixture() {
  const [owner, alice] = await ethers.getSigners();

  const cutFacet = await deploy("DiamondCutFacet");
  const loupeFacet = await deploy("BranchDiamondLoupeFacet");
  const counterFacet = await deploy("CounterFacet");
  const managerFacet = await deploy("BranchManagerFacet", [
    await cutFacet.getAddress(),
    await loupeFacet.getAddress(),
    await counterFacet.getAddress(),
  ]);

  const cuts = [];
  for (const facet of [cutFacet, loupeFacet, managerFacet]) {
    cuts.push({
      facetAddress: await facet.getAddress(),
      action: FacetCutAction.Add,
      functionSelectors: selectorsOf(facet),
    });
  }

  const diamond = await deploy("Diamond", [owner.address, cuts, ethers.ZeroAddress, "0x"]);
  const address = await diamond.getAddress();
  const manager = await ethers.getContractAt("BranchManagerFacet", address);

  return { owner, alice, address, manager, cutFacet, loupeFacet, counterFacet };
}

async function createBranch(manager) {
  await (await manager.createBranch()).wait();
  const branches = await manager.branches();
  return branches[branches.length - 1];
}

async function storedOwner(diamond) {
  const value = await ethers.provider.getStorage(diamond, DIAMOND_STORAGE_POSITION);
  return ethers.getAddress(ethers.dataSlice(value, 12));
}

describe("Branch diamond", function () {
  it("creates branch diamonds owned by the main diamond", async function () {
    const { address, manager } = await networkHelpers.loadFixture(fixture);
    await expect(manager.createBranch()).to.emit(manager, "BranchCreated");
    await createBranch(manager);

    const branches = await manager.branches();
    expect(await manager.branchCount()).to.equal(2n);
    expect(branches[0]).to.not.equal(branches[1]);
    for (const branch of branches) {
      expect(await manager.isBranch(branch)).to.equal(true);
      expect(await storedOwner(branch)).to.equal(address);
    }
  });

  it("shares one CounterFacet across branches", async function () {
    const { manager, cutFacet, loupeFacet, counterFacet } = await networkHelpers.loadFixture(fixture);
    const branches = [await createBranch(manager), await createBranch(manager)];

    for (const branch of branches) {
      const loupe = await ethers.getContractAt("BranchDiamondLoupeFacet", branch);
      expect([...(await loupe.facetAddresses())]).to.have.members([
        await cutFacet.getAddress(),
        await loupeFacet.getAddress(),
        await counterFacet.getAddress(),
      ]);
      for (const facet of [cutFacet, loupeFacet, counterFacet]) {
        expect([...(await loupe.facetFunctionSelectors(await facet.getAddress()))]).to.have.members(
          selectorsOf(facet),
        );
      }
    }
  });

  it("reports only the ERC-165 and diamond interfaces", async function () {
    const { address, manager } = await networkHelpers.loadFixture(fixture);
    const branch = await createBranch(manager);

    for (const diamond of [address, branch]) {
      const loupe = await ethers.getContractAt("BranchDiamondLoupeFacet", diamond);
      expect(await loupe.supportsInterface("0x01ffc9a7")).to.equal(true); // ERC-165
      expect(await loupe.supportsInterface("0x1f931c1c")).to.equal(true); // IDiamondCut
      expect(await loupe.supportsInterface("0x48e2b093")).to.equal(true); // IDiamondLoupe
      expect(await loupe.supportsInterface("0x36372b07")).to.equal(false); // IERC20
      expect(await loupe.supportsInterface("0xa219a025")).to.equal(false); // IERC20Metadata
    }
  });

  it("keeps separate counts on two branches", async function () {
    const { address, manager, counterFacet } = await networkHelpers.loadFixture(fixture);
    const first = await createBranch(manager);
    const second = await createBranch(manager);

    const firstCounter = await ethers.getContractAt("CounterFacet", first);
    const secondCounter = await ethers.getContractAt("CounterFacet", second);

    await expect(manager.incrementBranch(first)).to.emit(firstCounter, "Incremented").withArgs(1n);
    await manager.incrementBranch(first);
    await manager.incrementBranch(second);

    expect(await manager.counterOf(first)).to.equal(2n);
    expect(await manager.counterOf(second)).to.equal(1n);
    expect(await firstCounter.count()).to.equal(2n);
    expect(await secondCounter.count()).to.equal(1n);

    expect(BigInt(await ethers.provider.getStorage(first, COUNTER_STORAGE_POSITION))).to.equal(2n);
    expect(BigInt(await ethers.provider.getStorage(second, COUNTER_STORAGE_POSITION))).to.equal(1n);
    expect(await ethers.provider.getStorage(address, COUNTER_STORAGE_POSITION)).to.equal(ethers.ZeroHash);
    expect(await counterFacet.count()).to.equal(0n);
  });

  it("lets the main diamond upgrade one branch's facet", async function () {
    const { manager, counterFacet } = await networkHelpers.loadFixture(fixture);
    const first = await createBranch(manager);
    const second = await createBranch(manager);
    await manager.incrementBranch(first);

    const v2 = await deploy("CounterFacetV2");
    const v2Address = await v2.getAddress();
    const incrementBy = v2.interface.getFunction("incrementBy").selector;

    await manager.upgradeBranch(
      first,
      [
        { facetAddress: v2Address, action: FacetCutAction.Replace, functionSelectors: selectorsOf(counterFacet) },
        { facetAddress: v2Address, action: FacetCutAction.Add, functionSelectors: [incrementBy] },
      ],
      ethers.ZeroAddress,
      "0x",
    );

    const firstLoupe = await ethers.getContractAt("BranchDiamondLoupeFacet", first);
    const secondLoupe = await ethers.getContractAt("BranchDiamondLoupeFacet", second);
    const increment = counterFacet.interface.getFunction("increment").selector;
    expect(await firstLoupe.facetAddress(increment)).to.equal(v2Address);
    expect(await firstLoupe.facetAddress(incrementBy)).to.equal(v2Address);
    expect(await secondLoupe.facetAddress(increment)).to.equal(await counterFacet.getAddress());
    expect(await secondLoupe.facetAddress(incrementBy)).to.equal(ethers.ZeroAddress);

    expect(await manager.counterOf(first)).to.equal(1n);
    await manager.callBranch(first, v2.interface.encodeFunctionData("incrementBy", [5n]));
    expect(await manager.counterOf(first)).to.equal(6n);
    expect(await manager.counterOf(second)).to.equal(0n);
  });

  it("only lets the main diamond control its branches", async function () {
    const { owner, manager, counterFacet } = await networkHelpers.loadFixture(fixture);
    const branch = await createBranch(manager);
    const counter = await ethers.getContractAt("CounterFacet", branch);
    const cut = await ethers.getContractAt("DiamondCutFacet", branch);
    const increment = counterFacet.interface.getFunction("increment").selector;

    await expect(counter.increment()).to.be.revertedWithCustomError(counter, "NotOwner").withArgs(owner.address);
    await expect(
      cut.diamondCut(
        [{ facetAddress: ethers.ZeroAddress, action: FacetCutAction.Remove, functionSelectors: [increment] }],
        ethers.ZeroAddress,
        "0x",
      ),
    )
      .to.be.revertedWithCustomError(cut, "NotOwner")
      .withArgs(owner.address);
  });

  it("rejects other callers and unknown branches", async function () {
    const { owner, alice, manager } = await networkHelpers.loadFixture(fixture);
    const branch = await createBranch(manager);
    const asAlice = manager.connect(alice);

    await expect(asAlice.createBranch()).to.be.revertedWithCustomError(manager, "NotOwner");
    await expect(asAlice.incrementBranch(branch)).to.be.revertedWithCustomError(manager, "NotOwner");
    await expect(asAlice.callBranch(branch, "0x")).to.be.revertedWithCustomError(manager, "NotOwner");
    await expect(asAlice.upgradeBranch(branch, [], ethers.ZeroAddress, "0x")).to.be.revertedWithCustomError(
      manager,
      "NotOwner",
    );
    await expect(manager.incrementBranch(owner.address))
      .to.be.revertedWithCustomError(manager, "UnknownBranch")
      .withArgs(owner.address);
  });
});
