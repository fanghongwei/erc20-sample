import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Wallet, Transaction } from "ethers";
import { VaultSigner, vaultSignerFromEnv } from "../scripts/vault-signer.js";

// Public Besu test key. The mock vault signs with it; no vault service is required.
const wallet = new Wallet("0x8f2a55949038a9610f50fb23b5883af3b4ecb3c3bb792cbcefbd1542c692be63");

async function withVault(handler, run) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

describe("Vault signer", function () {
  it("is unused unless VAULT_URL is set", function () {
    const previous = process.env.VAULT_URL;
    delete process.env.VAULT_URL;
    try {
      assert.equal(vaultSignerFromEnv(), undefined);
    } finally {
      if (previous === undefined) delete process.env.VAULT_URL;
      else process.env.VAULT_URL = previous;
    }
  });

  it("posts the unsigned transaction and returns the vault signature", async function () {
    const unsigned = {
      type: 2,
      chainId: 1337,
      nonce: 0,
      gasLimit: 21000,
      maxFeePerGas: 1,
      maxPriorityFeePerGas: 1,
      to: "0x0000000000000000000000000000000000000001",
      value: 0,
    };
    const expected = Transaction.from(unsigned).unsignedSerialized;

    await withVault(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString());
      assert.equal(req.method, "POST");
      assert.equal(req.url, "/sign");
      assert.equal(body.transaction, expected);
      const signedTransaction = await wallet.signTransaction(unsigned);
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ signedTransaction }));
    }, async (vaultUrl) => {
      const signer = new VaultSigner(vaultUrl, wallet.address);
      const signed = await signer.signTransaction(unsigned);
      assert.equal(Transaction.from(signed).from, wallet.address);
    });
  });

  it("rejects message and typed-data signing", async function () {
    const signer = new VaultSigner("http://127.0.0.1:1", wallet.address);
    await assert.rejects(() => signer.signMessage("hello"), /not implemented/);
    await assert.rejects(() => signer.signTypedData({}, {}, {}), /not implemented/);
  });
});
