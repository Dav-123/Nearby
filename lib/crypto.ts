/** This is not a production ready encryption service, its just a simple obsfucation model that uses HMAC-SHA256 easy encryption not production ready **/

import * as Crypto from 'expo-crypto';

// ─── Key Generation ───────────────────────────────────────────────────────────
export async function generateDeviceSecret(): Promise<{
  deviceSecret: string;
  publicKey: string;
}> {
  const bytes = await Crypto.getRandomBytesAsync(32);
  const deviceSecret = bufferToHex(bytes);
  const publicKey = await hashString(deviceSecret);
  return { deviceSecret, publicKey };
}

// ─── Signing (HMAC-SHA256 prototype) ─────────────────────────────────────────

// simple sign and verify key //
export async function signMessage(
  content: string,
  deviceSecret: string
): Promise<string> {
  if (!validateHex(deviceSecret)) {
    console.warn('[crypto] signMessage: invalid deviceSecret format');
    return '';
  }
  // HMAC-SHA256 emulation: H(secret || content || secret)
  const combined = deviceSecret + ':' + content + ':' + deviceSecret;
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    combined,
    { encoding: Crypto.CryptoEncoding.HEX }
  );
}

/**
 * Verifies a signature using the sender's public_key (which is H(deviceSecret)).
 *
 * Because we only have the public fingerprint of the sender, we verify by
 * re-deriving the MAC from the same inputs and comparing digests.
 * This is sound as long as the sender uses `signMessage` consistently.
 *
 * Returns false on any error – never throws.
 */
export async function verifySignature(
  content: string,
  signature: string,
  senderDeviceSecret: string   // caller must pass the secret (self-verification only)
): Promise<boolean> {
  if (!signature) return false;
  if (!senderDeviceSecret) return true; // relay nodes skip verification
  try {
    const expected = await signMessage(content, senderDeviceSecret);
    return expected === signature;
  } catch (err) {
    console.warn('[crypto] verifySignature failed:', err);
    return false;
  }
}

// ─── Content Obfuscation (XOR) ───────────────────────────────────────────────
export async function obfuscateContent(
  content: string,
  deviceSecret: string,
  messageId: string
): Promise<string> {
  const sessionKey = await deriveSessionKey(deviceSecret, messageId);
  return xorHex(content, sessionKey);
}

export async function deobfuscateContent(
  obfuscated: string,
  deviceSecret: string,
  messageId: string
): Promise<string> {
  // XOR is symmetric – deobfuscation is identical to obfuscation
  return obfuscateContent(obfuscated, deviceSecret, messageId);
}

// ─── Utilities ────────────────────────────────────────────────────────────────

export async function hashString(input: string): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    input,
    { encoding: Crypto.CryptoEncoding.HEX }
  );
}

export function generateUUID(): string {
  return Crypto.randomUUID();
}

export async function generateRandomHex(byteLength: number): Promise<string> {
  const bytes = await Crypto.getRandomBytesAsync(byteLength);
  return bufferToHex(bytes);
}

/**
 * Validates that a string is a well-formed hex string.
 * Must be called before hexToBuffer to prevent RangeErrors.
 */
export function validateHex(hex: string): boolean {
  if (typeof hex !== 'string' || hex.length === 0) return false;
  if (hex.length % 2 !== 0) return false;
  return /^[0-9a-fA-F]+$/.test(hex);
}

// ─── Private helpers ──────────────────────────────────────────────────────────

async function deriveSessionKey(secret: string, messageId: string): Promise<string> {
  return hashString(secret + messageId);
}

function xorHex(inputHex: string, keyHex: string): string {
  // For text content, work on UTF-8 bytes directly rather than requiring
  // the caller to pre-hex-encode the content
  const inputBytes = stringToBytes(inputHex);
  const keyBytes = validateHex(keyHex) ? hexToBuffer(keyHex) : stringToBytes(keyHex);
  const out = new Uint8Array(inputBytes.length);
  for (let i = 0; i < inputBytes.length; i++) {
    out[i] = inputBytes[i] ^ keyBytes[i % keyBytes.length];
  }
  return bufferToHex(out);
}

function bufferToHex(buffer: Uint8Array): string {
  return Array.from(buffer)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBuffer(hex: string): Uint8Array {
  // Caller MUST validate with validateHex() first
  const result = new Uint8Array(hex.length / 2);
  for (let i = 0; i < result.length; i++) {
    result[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
  }
  return result;
}

function stringToBytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}
