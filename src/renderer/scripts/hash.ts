import * as crypto from 'node:crypto';

// Return the SHA-256 hash of the given data, as a hexadecimal string.

export const sha256 = (data: string | Uint8Array): string => {
  return crypto.createHash('sha256').update(data).digest('hex');
};

// Return a short version of the SHA-256 hash of the given data, i.e. its first 16 hexadecimal characters (64 bits),
// which is enough to identify something (e.g., a folder or a cache) without clashes.

export const shortSha256 = (data: string | Uint8Array): string => {
  return sha256(data).slice(0, 16);
};
