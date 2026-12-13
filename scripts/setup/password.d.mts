// Types for password.mjs, so the web app's tests can check the two agree.
export function hashPassword(password: string): string;
export function parsePasswordHash(
  stored: string | undefined,
): { N: number; r: number; p: number; salt: Buffer; hash: Buffer } | null;
export function verifyPassword(password: string, stored: string): boolean;
