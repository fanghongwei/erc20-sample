import { network } from "hardhat";
import { deployDiamond } from "./diamond.js";
import { vaultSignerFromEnv } from "./vault-signer.js";

const { ethers } = await network.create();
const { chainId } = await ethers.provider.getNetwork();

const signer = vaultSignerFromEnv(ethers.provider);
const { address, facets, init, owner } = await deployDiamond(ethers, signer ? { signer } : {});

console.log(`Deployed on chain ${chainId} from ${await owner.getAddress()}`);
console.log(`Diamond:            ${address}`);
for (const [name, facet] of Object.entries(facets)) {
  console.log(`${`${name}:`.padEnd(20)}${await facet.getAddress()}`);
}
console.log(`DiamondInit:        ${await init.getAddress()}`);
