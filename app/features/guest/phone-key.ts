import { createKeyPairSignerFromPrivateKeyBytes, getBase64Decoder, getBase64Encoder, KeyPairSigner } from '@solana/kit'

/** 32 fresh random bytes for a new pouch key. */
export function newPhoneSecret(
  random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n)),
): string {
  return getBase64Decoder().decode(random(32))
}

/**
 * Rebuild the pouch key's signer from its stored bytes. Those 32 bytes are the whole key, kept in the
 * phone's SecureStore: anything that can read this app's secure storage can spend what is left of the
 * pouch, to any account, until the party ends or the guest revokes. The token program's cap still holds.
 */
export async function phoneSignerFromSecret(secret: string): Promise<KeyPairSigner> {
  const bytes = new Uint8Array(getBase64Encoder().encode(secret))
  if (bytes.length !== 32) throw new Error('The stored pouch key is damaged')
  return createKeyPairSignerFromPrivateKeyBytes(bytes)
}
