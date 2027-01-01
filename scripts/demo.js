import assert from "node:assert/strict";
import { network } from "hardhat";
import { deployDiamond, upgradeToV2 } from "./diamond.js";
import { vaultSignerFromEnv } from "./vault-signer.js";

const { ethers } = await network.create();
const signers = await ethers.getSigners();
const vault = vaultSignerFromEnv(ethers.provider);
const owner = vault ?? signers[0];
const alice = signers[1];
assert(alice, "The demo needs two accounts.");

const { chainId } = await ethers.provider.getNetwork();
const d = await deployDiamond(ethers, vault ? { signer: vault } : {});
console.log(`Chain ${chainId}`);
console.log(`Diamond: ${d.address}`);
for (const [name, facet] of Object.entries(d.facets)) {
  console.log(`  ${name}: ${await facet.getAddress()}`);
}

const amount = ethers.parseEther("250");
const transferTx = await d.token.transfer(alice.address, amount);
await transferTx.wait();
assert.equal(await d.token.balanceOf(alice.address), amount);
console.log(`Transfer: 250 DMT to ${alice.address} (tx ${transferTx.hash})`);

const { v2Address, tokenV2 } = await upgradeToV2(ethers, vault ? { ...d, signer: vault } : d);
const selector = tokenV2.interface.getFunction("transfer").selector;
assert.equal(await d.loupe.facetAddress(selector), v2Address);
assert.equal(await tokenV2.version(), 2n);
assert.equal(await tokenV2.balanceOf(alice.address), amount);
console.log(`Upgrade: ERC20FacetV2 at ${v2Address}, balances preserved`);

const burnTx = await tokenV2.connect(alice).burn(ethers.parseEther("50"));
await burnTx.wait();
assert.equal(await tokenV2.balanceOf(alice.address), ethers.parseEther("200"));
console.log(`Burn: 50 DMT burned with the new V2 function (tx ${burnTx.hash})`);
console.log(`Owner balance: ${ethers.formatEther(await tokenV2.balanceOf(await owner.getAddress()))} DMT`);
