import { expect } from "chai";
import { network } from "hardhat";
import { FacetCutAction, deployDiamond, selectorsOf, upgradeToV2 } from "../scripts/diamond.js";

const { ethers, networkHelpers } = await network.create();

async function fixture() {
  const [owner, alice, bob] = await ethers.getSigners();
  const d = await deployDiamond(ethers);
  return { ...d, owner, alice, bob };
}

describe("ERC20 diamond", function () {
  describe("setup", function () {
    it("initializes the owner and the token", async function () {
      const { owner, ownership, token } = await networkHelpers.loadFixture(fixture);
      expect(await ownership.owner()).to.equal(owner.address);
      expect(await token.name()).to.equal("Diamond Token");
      expect(await token.symbol()).to.equal("DMT");
      expect(await token.decimals()).to.equal(18n);
      expect(await token.totalSupply()).to.equal(ethers.parseEther("1000000"));
      expect(await token.balanceOf(owner.address)).to.equal(ethers.parseEther("1000000"));
    });

    it("keeps state out of the low storage slots", async function () {
      const { address } = await networkHelpers.loadFixture(fixture);
      for (let slot = 0; slot < 5; slot++) {
        expect(await ethers.provider.getStorage(address, slot)).to.equal(ethers.ZeroHash);
      }
      const diamondSlot = "0xd67a9f8689db9b3fbba69b7b1030b9bffdf76d5c88c0a995eefdee04e5896800";
      expect(await ethers.provider.getStorage(address, diamondSlot)).to.not.equal(ethers.ZeroHash);
    });

    it("reverts on an unknown function", async function () {
      const { address, owner, diamond } = await networkHelpers.loadFixture(fixture);
      await expect(owner.sendTransaction({ to: address, data: "0xdeadbeef" }))
        .to.be.revertedWithCustomError(diamond, "FunctionNotFound")
        .withArgs("0xdeadbeef");
    });
  });

  describe("diamondLoupe", function () {
    it("lists every facet and its selectors", async function () {
      const { loupe, facets } = await networkHelpers.loadFixture(fixture);
      const addresses = await loupe.facetAddresses();
      expect(addresses).to.have.lengthOf(4);

      for (const facet of Object.values(facets)) {
        const facetAddress = await facet.getAddress();
        expect(addresses).to.include(facetAddress);
        expect([...(await loupe.facetFunctionSelectors(facetAddress))]).to.have.members(selectorsOf(facet));
      }

      const listed = await loupe.facets();
      expect(listed).to.have.lengthOf(4);
      const transfer = facets.ERC20Facet.interface.getFunction("transfer").selector;
      expect(await loupe.facetAddress(transfer)).to.equal(await facets.ERC20Facet.getAddress());
    });

    it("reports the supported interfaces", async function () {
      const { loupe } = await networkHelpers.loadFixture(fixture);
      expect(await loupe.supportsInterface("0x01ffc9a7")).to.equal(true); // ERC-165
      expect(await loupe.supportsInterface("0x1f931c1c")).to.equal(true); // IDiamondCut
      expect(await loupe.supportsInterface("0x48e2b093")).to.equal(true); // IDiamondLoupe
      expect(await loupe.supportsInterface("0x36372b07")).to.equal(true); // IERC20
      expect(await loupe.supportsInterface("0xffffffff")).to.equal(false);
    });
  });

  describe("ERC20 facet", function () {
    it("transfers tokens", async function () {
      const { owner, alice, token } = await networkHelpers.loadFixture(fixture);
      await expect(token.transfer(alice.address, 100n)).to.changeTokenBalances(ethers, token, [owner, alice], [-100n, 100n]);
    });

    it("supports approve and transferFrom", async function () {
      const { owner, alice, bob, token } = await networkHelpers.loadFixture(fixture);
      await token.approve(alice.address, 50n);
      await token.connect(alice).transferFrom(owner.address, bob.address, 50n);
      expect(await token.balanceOf(bob.address)).to.equal(50n);
      expect(await token.allowance(owner.address, alice.address)).to.equal(0n);
    });

    it("lets only the owner mint", async function () {
      const { alice, token } = await networkHelpers.loadFixture(fixture);
      await token.mint(alice.address, 10n);
      expect(await token.balanceOf(alice.address)).to.equal(10n);
      await expect(token.connect(alice).mint(alice.address, 10n)).to.be.revertedWithCustomError(token, "NotOwner");
    });
  });

  describe("diamondCut", function () {
    it("upgrades the ERC20 facet and keeps balances", async function () {
      const d = await networkHelpers.loadFixture(fixture);
      await d.token.transfer(d.alice.address, 100n);

      const { v2Address, tokenV2 } = await upgradeToV2(ethers, d);

      expect(await tokenV2.version()).to.equal(2n);
      expect(await tokenV2.balanceOf(d.alice.address)).to.equal(100n);
      const transfer = tokenV2.interface.getFunction("transfer").selector;
      expect(await d.loupe.facetAddress(transfer)).to.equal(v2Address);
      expect(await d.loupe.facetAddresses()).to.not.include(await d.facets.ERC20Facet.getAddress());

      await tokenV2.connect(d.alice).burn(40n);
      expect(await tokenV2.balanceOf(d.alice.address)).to.equal(60n);
    });

    it("removes a function", async function () {
      const { cut, loupe, token } = await networkHelpers.loadFixture(fixture);
      const mint = token.interface.getFunction("mint").selector;
      await cut.diamondCut(
        [{ facetAddress: ethers.ZeroAddress, action: FacetCutAction.Remove, functionSelectors: [mint] }],
        ethers.ZeroAddress,
        "0x",
      );
      expect(await loupe.facetAddress(mint)).to.equal(ethers.ZeroAddress);
    });

    it("rejects cuts from anyone but the owner", async function () {
      const { alice, cut, token } = await networkHelpers.loadFixture(fixture);
      const mint = token.interface.getFunction("mint").selector;
      await expect(
        cut
          .connect(alice)
          .diamondCut(
            [{ facetAddress: ethers.ZeroAddress, action: FacetCutAction.Remove, functionSelectors: [mint] }],
            ethers.ZeroAddress,
            "0x",
          ),
      ).to.be.revertedWithCustomError(cut, "NotOwner");
    });

    it("rejects invalid cuts", async function () {
      const { cut, facets, token } = await networkHelpers.loadFixture(fixture);
      const mint = token.interface.getFunction("mint").selector;
      const erc20 = await facets.ERC20Facet.getAddress();
      const run = (facetAddress, action, selector = mint) =>
        cut.diamondCut([{ facetAddress, action, functionSelectors: [selector] }], ethers.ZeroAddress, "0x");

      await expect(run(erc20, FacetCutAction.Add)).to.be.revertedWithCustomError(cut, "FunctionAlreadyExists");
      await expect(run(erc20, FacetCutAction.Replace)).to.be.revertedWithCustomError(cut, "SameFacetReplacement");
      await expect(run(erc20, FacetCutAction.Replace, "0xdeadbeef")).to.be.revertedWithCustomError(
        cut,
        "FunctionDoesNotExist",
      );
      await expect(run(erc20, FacetCutAction.Remove)).to.be.revertedWithCustomError(cut, "RemoveRequiresZeroAddress");
      await expect(run(ethers.ZeroAddress, FacetCutAction.Add)).to.be.revertedWithCustomError(cut, "NoCodeAtFacet");
    });

    it("cannot run the initializer twice", async function () {
      const { owner, cut, init, token } = await networkHelpers.loadFixture(fixture);
      const mint = token.interface.getFunction("mint").selector;
      const data = init.interface.encodeFunctionData("init", ["Again", "AGN", owner.address, 1n]);
      await expect(
        cut.diamondCut(
          [{ facetAddress: ethers.ZeroAddress, action: FacetCutAction.Remove, functionSelectors: [mint] }],
          await init.getAddress(),
          data,
        ),
      ).to.be.revertedWithCustomError(init, "InvalidInitialization");
    });
  });

  describe("ownership", function () {
    it("transfers ownership", async function () {
      const { owner, alice, ownership } = await networkHelpers.loadFixture(fixture);
      await expect(ownership.connect(alice).transferOwnership(alice.address)).to.be.revertedWithCustomError(
        ownership,
        "NotOwner",
      );
      await expect(ownership.transferOwnership(alice.address))
        .to.emit(ownership, "OwnershipTransferred")
        .withArgs(owner.address, alice.address);
      expect(await ownership.owner()).to.equal(alice.address);
    });
  });
});
