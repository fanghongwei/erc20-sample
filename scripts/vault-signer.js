import { AbstractSigner, Transaction, getAddress } from "ethers";

/// Placeholder signer that asks a vault to sign each transaction.
/// The vault is expected to implement POST /sign as documented in the README.
export class VaultSigner extends AbstractSigner {
  #vaultUrl;
  #address;

  constructor(vaultUrl, address, provider) {
    super(provider ?? null);
    this.#vaultUrl = vaultUrl.replace(/\/+$/, "");
    this.#address = getAddress(address);
  }

  async getAddress() {
    return this.#address;
  }

  connect(provider) {
    return new VaultSigner(this.#vaultUrl, this.#address, provider);
  }

  async signTransaction(tx) {
    const unsigned = Transaction.from(tx).unsignedSerialized;
    const response = await fetch(`${this.#vaultUrl}/sign`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ transaction: unsigned }),
    });
    if (!response.ok) {
      throw new Error(`Vault /sign failed with HTTP ${response.status}: ${await response.text()}`);
    }
    const body = await response.json();
    if (typeof body.signedTransaction !== "string") {
      throw new Error("Vault /sign response is missing signedTransaction");
    }
    const signed = Transaction.from(body.signedTransaction);
    if (signed.from !== this.#address) {
      throw new Error(`Vault signed with ${signed.from}, expected ${this.#address}`);
    }
    return signed.serialized;
  }

  async signMessage() {
    throw new Error("VaultSigner.signMessage is not implemented");
  }

  async signTypedData() {
    throw new Error("VaultSigner.signTypedData is not implemented");
  }
}

/// Returns a vault signer when VAULT_URL is set, otherwise undefined.
export function vaultSignerFromEnv(provider) {
  const vaultUrl = process.env.VAULT_URL;
  if (!vaultUrl) return undefined;
  const address = process.env.SIGNER_ADDRESS;
  if (!address) throw new Error("SIGNER_ADDRESS is required when VAULT_URL is set");
  return new VaultSigner(vaultUrl, address, provider);
}
