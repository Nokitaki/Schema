import crypto from "crypto";
import db from "./db";

export interface SafeUser {
  id: string;
  name: string;
  username: string;
  email?: string;
  role: string;
  auth_provider?: string;
}

/**
 * Hashes a plaintext password using crypto.scrypt with a random salt.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return `${salt}:${derivedKey.toString("hex")}`;
}

/**
 * Verifies a plaintext password against a stored password hash.
 * Only supports the scrypt salt:hash format.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;

  // Scrypt salt:hash verification
  if (storedHash.includes(":")) {
    const [salt, key] = storedHash.split(":");
    if (!salt || !key) return false;

    try {
      const derivedKey = crypto.scryptSync(password, salt, 64);
      const keyBuffer = Buffer.from(key, "hex");
      if (keyBuffer.length !== derivedKey.length) return false;
      return crypto.timingSafeEqual(keyBuffer, derivedKey);
    } catch {
      return false;
    }
  }

  return false;
}

// ---------------------------------------------------------------------------
// Session signing (HMAC-SHA256)
// ---------------------------------------------------------------------------

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || "dev-fallback-secret-change-in-production";
}

/**
 * Creates an HMAC-signed session token from a user ID.
 * Format: userId.signature
 */
export function signSession(userId: string): string {
  const hmac = crypto.createHmac("sha256", getSessionSecret());
  hmac.update(userId);
  const signature = hmac.digest("hex");
  return `${userId}.${signature}`;
}

/**
 * Verifies an HMAC-signed session token and extracts the user ID.
 * Returns null if the token is invalid or tampered with.
 */
export function verifySession(token: string): string | null {
  if (!token || !token.includes(".")) return null;

  const lastDotIndex = token.lastIndexOf(".");
  const userId = token.substring(0, lastDotIndex);
  const signature = token.substring(lastDotIndex + 1);

  if (!userId || !signature) return null;

  const hmac = crypto.createHmac("sha256", getSessionSecret());
  hmac.update(userId);
  const expectedSignature = hmac.digest("hex");

  // Timing-safe comparison to prevent timing attacks
  try {
    const sigBuffer = Buffer.from(signature, "hex");
    const expectedBuffer = Buffer.from(expectedSignature, "hex");
    if (sigBuffer.length !== expectedBuffer.length) return null;
    if (!crypto.timingSafeEqual(sigBuffer, expectedBuffer)) return null;
  } catch {
    return null;
  }

  return userId;
}

// ---------------------------------------------------------------------------
// Rate limiter (in-memory, per-IP/identifier)
// ---------------------------------------------------------------------------

interface RateLimitEntry {
  attempts: number;
  firstAttempt: number;
  lockedUntil: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 10; // max attempts per window
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minute lockout

/**
 * Checks if a login attempt is allowed for the given identifier.
 * Returns { allowed: true } or { allowed: false, retryAfterSeconds }.
 */
export function checkRateLimit(identifier: string): { allowed: boolean; retryAfterSeconds?: number } {
  const now = Date.now();
  const entry = rateLimitStore.get(identifier);

  if (!entry) {
    rateLimitStore.set(identifier, { attempts: 1, firstAttempt: now, lockedUntil: 0 });
    return { allowed: true };
  }

  // Currently locked out
  if (entry.lockedUntil > now) {
    return { allowed: false, retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000) };
  }

  // Window expired, reset
  if (now - entry.firstAttempt > RATE_LIMIT_WINDOW_MS) {
    rateLimitStore.set(identifier, { attempts: 1, firstAttempt: now, lockedUntil: 0 });
    return { allowed: true };
  }

  entry.attempts++;

  if (entry.attempts > MAX_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_DURATION_MS;
    return { allowed: false, retryAfterSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000) };
  }

  return { allowed: true };
}

/**
 * Resets rate limit for an identifier (e.g., after successful login).
 */
export function resetRateLimit(identifier: string): void {
  rateLimitStore.delete(identifier);
}

// Periodic cleanup of stale entries (every 5 minutes)
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitStore) {
    if (now - entry.firstAttempt > RATE_LIMIT_WINDOW_MS && entry.lockedUntil < now) {
      rateLimitStore.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

// ---------------------------------------------------------------------------
// User helpers
// ---------------------------------------------------------------------------

/**
 * Strips sensitive fields like password_hash from user object.
 */
export function sanitizeUser(user: any): SafeUser {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email || `${user.username}@schema.local`,
    role: user.role || "member",
    auth_provider: user.auth_provider || "local",
  };
}

/**
 * Finds user by ID and returns sanitized representation.
 */
export function findUserById(id: string): SafeUser | null {
  try {
    const user = db.prepare("SELECT id, name, username, email, role, auth_provider FROM users WHERE id = ?").get(id) as any;
    return user ? sanitizeUser(user) : null;
  } catch (err) {
    console.error("findUserById error:", err);
    return null;
  }
}

/**
 * Finds user by username or email (case-insensitive) including password_hash for auth checks.
 */
export function findUserByUsernameOrEmail(identifier: string): any | null {
  try {
    const clean = identifier.trim().toLowerCase();
    const user = db.prepare(`
      SELECT id, name, username, email, password_hash, role, auth_provider 
      FROM users 
      WHERE LOWER(username) = ? OR LOWER(email) = ?
    `).get(clean, clean) as any;
    return user || null;
  } catch (err) {
    console.error("findUserByUsernameOrEmail error:", err);
    return null;
  }
}

/**
 * Creates a new local user with hashed password.
 */
export function createLocalUser(data: {
  name: string;
  username: string;
  email?: string;
  password: string;
  role?: string;
}): SafeUser {
  const id = `user-${crypto.randomUUID()}`;
  const username = data.username.trim().toLowerCase();
  const email = data.email?.trim().toLowerCase() || `${username}@schema.local`;
  const passwordHash = hashPassword(data.password);
  const role = data.role || "member";

  db.prepare(`
    INSERT INTO users (id, name, username, email, password_hash, role, auth_provider)
    VALUES (?, ?, ?, ?, ?, ?, 'local')
  `).run(id, data.name.trim(), username, email, passwordHash, role);

  return {
    id,
    name: data.name.trim(),
    username,
    email,
    role,
    auth_provider: "local",
  };
}

/**
 * Microsoft SSO configuration status.
 */
export function getMicrosoftAuthConfig() {
  const clientId = process.env.AZURE_AD_CLIENT_ID || "";
  const tenantId = process.env.AZURE_AD_TENANT_ID || "common";
  const clientSecret = process.env.AZURE_AD_CLIENT_SECRET || "";
  const redirectUri = process.env.AZURE_AD_REDIRECT_URI || "/api/auth/microsoft/callback";

  const isConfigured = Boolean(clientId && clientSecret);

  return {
    isConfigured,
    clientId,
    tenantId,
    redirectUri,
  };
}
