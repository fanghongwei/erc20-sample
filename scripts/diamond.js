export const FacetCutAction = { Add: 0, Replace: 1, Remove: 2 };

export function selectorsOf(contract) {
  const selectors = [];
  contract.interface.forEachFunction((fn) => selectors.push(fn.selector));
  return selectors;
}

async function deploy(ethers, name, args = [], signer) {
  const contract = signer ? await ethers.deployContract(name, args, signer) : await ethers.deployContract(name, args);
  await contract.waitForDeployment();
  return contract;
}

export async function deployDiamond(ethers, { name = "Diamond Token", symbol = "DMT", supply, signer } = {}) {
  const owner = signer ?? (await ethers.getSigners())[0];
  const initialSupply = supply ?? ethers.parseEther("1000000");

  const facets = {};
  for (const facetName of ["DiamondCutFacet", "DiamondLoupeFacet", "OwnershipFacet", "ERC20Facet"]) {
    facets[facetName] = await deploy(ethers, facetName, [], signer);
  }

  const cuts = [];
  for (const facet of Object.values(facets)) {
    cuts.push({
      facetAddress: await facet.getAddress(),
      action: FacetCutAction.Add,
      functionSelectors: selectorsOf(facet),
    });
  }

  const init = await deploy(ethers, "DiamondInit", [], signer);
  const initData = init.interface.encodeFunctionData("init", [name, symbol, await owner.getAddress(), initialSupply]);

  const diamond = await deploy(ethers, "Diamond", [await owner.getAddress(), cuts, await init.getAddress(), initData], signer);
  const address = await diamond.getAddress();

  // Every facet is called through the single diamond address.
  return {
    owner,
    address,
    diamond,
    facets,
    init,
    cut: await ethers.getContractAt("DiamondCutFacet", address, signer),
    loupe: await ethers.getContractAt("DiamondLoupeFacet", address, signer),
    ownership: await ethers.getContractAt("OwnershipFacet", address, signer),
    token: await ethers.getContractAt("ERC20Facet", address, signer),
  };
}

export async function upgradeToV2(ethers, { address, cut, facets, signer }) {
  const v2 = await deploy(ethers, "ERC20FacetV2", [], signer);
  const v2Address = await v2.getAddress();

  const existing = selectorsOf(facets.ERC20Facet);
  const added = selectorsOf(v2).filter((s) => !existing.includes(s));

  const tx = await cut.diamondCut(
    [
      { facetAddress: v2Address, action: FacetCutAction.Replace, functionSelectors: existing },
      { facetAddress: v2Address, action: FacetCutAction.Add, functionSelectors: added },
    ],
    ethers.ZeroAddress,
    "0x",
  );
  await tx.wait();

  return { v2, v2Address, tokenV2: await ethers.getContractAt("ERC20FacetV2", address, signer) };
}
