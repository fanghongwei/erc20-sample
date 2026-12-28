import { network } from "hardhat";
import { deployDiamond } from "./diamond.js";

const { ethers } = await network.create();
const { chainId } = await ethers.provider.getNetwork();

const { address, facets, init, owner } = await deployDiamond(ethers);

console.log(`Deployed on chain ${chainId} from ${owner.address}`);
console.log(`Diamond:            ${address}`);
for (const [name, facet] of Object.entries(facets)) {
  console.log(`${`${name}:`.padEnd(20)}${await facet.getAddress()}`);
}
console.log(`DiamondInit:        ${await init.getAddress()}`);
