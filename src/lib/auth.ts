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

/**
 * Clears all rate limiting entries.
 */
export function clearRateLimits(): void {
  rateLimitStore.clear();
}

// Clear store on startup
clearRateLimits();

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

export interface UpdateProfileParams {
  name?: string;
  username?: string;
}

/**
 * Updates a user's profile (name and/or username).
 * Validates display name (1-60 chars) and unique username (3-30 chars, alphanumeric + ._-).
 * Ensures at least one field changed and username remains globally unique.
 */
export function updateUserProfile(
  userId: string,
  params: UpdateProfileParams
): { success: true; user: SafeUser } | { success: false; error: string; status: number } {
  const user = db.prepare("SELECT id, name, username, email, role, auth_provider FROM users WHERE id = ?").get(userId) as any;
  if (!user) {
    return { success: false, error: "User not found", status: 404 };
  }

  let newName = user.name;
  let newUsername = user.username.toLowerCase();
  let nameChanged = false;
  let usernameChanged = false;

  // Validate Name if provided
  if (params.name !== undefined) {
    const cleanName = params.name.trim();
    if (cleanName.length === 0) {
      return { success: false, error: "Display name cannot be empty", status: 400 };
    }
    if (cleanName.length > 60) {
      return { success: false, error: "Display name cannot exceed 60 characters", status: 400 };
    }
    if (cleanName !== user.name) {
      newName = cleanName;
      nameChanged = true;
    }
  }

  // Validate Username if provided
  if (params.username !== undefined) {
    const cleanUsername = params.username.trim().toLowerCase();
    if (cleanUsername.length < 3) {
      return { success: false, error: "Username must be at least 3 characters", status: 400 };
    }
    if (cleanUsername.length > 30) {
      return { success: false, error: "Username must be at most 30 characters", status: 400 };
    }
    if (!/^[a-z0-9._-]+$/.test(cleanUsername)) {
      return {
        success: false,
        error: "Username can only contain letters, numbers, periods, hyphens, and underscores",
        status: 400,
      };
    }
    if (cleanUsername !== user.username.toLowerCase()) {
      // Check uniqueness
      const existing = db.prepare("SELECT id FROM users WHERE LOWER(username) = ? AND id != ?").get(cleanUsername, userId) as any;
      if (existing) {
        return { success: false, error: "Username is already taken", status: 409 };
      }
      newUsername = cleanUsername;
      usernameChanged = true;
    }
  }

  if (!nameChanged && !usernameChanged) {
    return { success: false, error: "No changes were made to your profile", status: 400 };
  }

  // Update in database
  if (usernameChanged) {
    if (!user.email || user.email === `${user.username.toLowerCase()}@schema.local`) {
      db.prepare("UPDATE users SET name = ?, username = ?, email = ? WHERE id = ?").run(
        newName,
        newUsername,
        `${newUsername}@schema.local`,
        userId
      );
    } else {
      db.prepare("UPDATE users SET name = ?, username = ? WHERE id = ?").run(newName, newUsername, userId);
    }
  } else {
    db.prepare("UPDATE users SET name = ? WHERE id = ?").run(newName, userId);
  }

  const updated = db.prepare("SELECT id, name, username, email, role, auth_provider FROM users WHERE id = ?").get(userId) as any;
  return { success: true, user: sanitizeUser(updated) };
}

/**
 * Updates a user's username.
 * Validates format, length (3-30), uniqueness, and ensures it's different from the current username.
 */
export function updateUsername(
  userId: string,
  newUsername: string
): { success: true; user: SafeUser } | { success: false; error: string; status: number } {
  if (!newUsername || typeof newUsername !== "string") {
    return { success: false, error: "Username is required", status: 400 };
  }
  return updateUserProfile(userId, { username: newUsername });
}

/**
 * Creates a new user account provisioned by an administrator.
 */
export function createUserByAdmin(
  callerAdminId: string,
  data: {
    name?: string;
    username?: string;
    password?: string;
    role?: string;
  }
): { success: true; user: SafeUser } | { success: false; error: string; status: number } {
  const caller = db.prepare("SELECT id, role FROM users WHERE id = ?").get(callerAdminId) as any;
  if (!caller || caller.role !== "admin") {
    return { success: false, error: "Forbidden: Admin privileges required", status: 403 };
  }

  const cleanName = (data.name || "").trim();
  if (!cleanName) {
    return { success: false, error: "Display name is required", status: 400 };
  }
  if (cleanName.length > 60) {
    return { success: false, error: "Display name cannot exceed 60 characters", status: 400 };
  }

  const cleanUsername = (data.username || "").trim().toLowerCase();
  if (cleanUsername.length < 3) {
    return { success: false, error: "Username must be at least 3 characters", status: 400 };
  }
  if (cleanUsername.length > 30) {
    return { success: false, error: "Username must be at most 30 characters", status: 400 };
  }
  if (!/^[a-z0-9._-]+$/.test(cleanUsername)) {
    return {
      success: false,
      error: "Username can only contain letters, numbers, periods, hyphens, and underscores",
      status: 400,
    };
  }

  // Check unique username
  const existing = db.prepare("SELECT id FROM users WHERE LOWER(username) = ?").get(cleanUsername) as any;
  if (existing) {
    return { success: false, error: "Username is already taken", status: 409 };
  }

  if (!data.password || data.password.length < 6) {
    return { success: false, error: "Password must be at least 6 characters", status: 400 };
  }

  const role = data.role === "admin" ? "admin" : "member";
  const user = createLocalUser({
    name: cleanName,
    username: cleanUsername,
    password: data.password,
    role,
  });

  return { success: true, user };
}

/**
 * Updates a user's role (admin or member).
 * Enforces admin authorization, prevents demoting the last remaining admin,
 * and ensures caller cannot demote themselves from the team management panel.
 */
export function updateUserRole(
  targetUserId: string,
  newRole: "admin" | "member",
  callerAdminId: string
): { success: true; user: SafeUser } | { success: false; error: string; status: number } {
  // Verify caller exists and is admin
  const caller = db.prepare("SELECT id, role FROM users WHERE id = ?").get(callerAdminId) as any;
  if (!caller || caller.role !== "admin") {
    return { success: false, error: "Forbidden: Admin privileges required", status: 403 };
  }

  // Prevent admin from demoting themselves
  if (callerAdminId === targetUserId && newRole === "member") {
    return {
      success: false,
      error: "You cannot demote your own account from the team management panel",
      status: 400,
    };
  }

  // Validate target user exists
  const target = db.prepare("SELECT id, name, username, email, role, auth_provider FROM users WHERE id = ?").get(targetUserId) as any;
  if (!target) {
    return { success: false, error: "User not found", status: 404 };
  }

  // Validate role
  if (newRole !== "admin" && newRole !== "member") {
    return { success: false, error: "Invalid role specified. Must be 'admin' or 'member'", status: 400 };
  }

  if (target.role === newRole) {
    return { success: true, user: sanitizeUser(target) };
  }

  // Protect against removing the last admin
  if (target.role === "admin" && newRole === "member") {
    const adminCount = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'").get() as { count: number };
    if (adminCount.count <= 1) {
      return {
        success: false,
        error: "Cannot demote the only remaining administrator. Elevate another member first.",
        status: 400,
      };
    }
  }

  // Update in database
  db.prepare("UPDATE users SET role = ? WHERE id = ?").run(newRole, targetUserId);

  const updated = db.prepare("SELECT id, name, username, email, role, auth_provider FROM users WHERE id = ?").get(targetUserId) as any;
  return { success: true, user: sanitizeUser(updated) };
}

/**
 * Deletes a user by an admin.
 * Protects against:
 * - Admin deleting their own account while logged in
 * - Deleting the last remaining administrator account
 * - Safely reassigns schemas/remarks/PRs to preserve project integrity.
 */
export function deleteUser(
  targetUserId: string,
  callerAdminId: string
): { success: true } | { success: false; error: string; status: number } {
  if (callerAdminId === targetUserId) {
    return { success: false, error: "You cannot delete your own account while logged in", status: 400 };
  }

  const caller = db.prepare("SELECT id, role FROM users WHERE id = ?").get(callerAdminId) as any;
  if (!caller || caller.role !== "admin") {
    return { success: false, error: "Forbidden: Admin privileges required", status: 403 };
  }

  const target = db.prepare("SELECT id, name, username, role FROM users WHERE id = ?").get(targetUserId) as any;
  if (!target) {
    return { success: false, error: "User not found", status: 404 };
  }

  if (target.role === "admin") {
    const otherAdmins = db
      .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin' AND id != ?")
      .get(targetUserId) as { count: number };
    if (!otherAdmins || otherAdmins.count === 0) {
      return { success: false, error: "Cannot delete the last remaining administrator account", status: 400 };
    }
  }

  try {
    // Reassign owned schemas and remarks to callerAdminId to preserve project history
    db.prepare("UPDATE schemas SET owner_id = ? WHERE owner_id = ?").run(callerAdminId, targetUserId);
    db.prepare("UPDATE schema_remarks SET updated_by = ? WHERE updated_by = ?").run(callerAdminId, targetUserId);
    db.prepare("UPDATE pull_requests SET creator_id = ? WHERE creator_id = ?").run(callerAdminId, targetUserId);
    db.prepare("UPDATE pull_requests SET approver_id = ? WHERE approver_id = ?").run(callerAdminId, targetUserId);
    db.prepare("UPDATE catalog_items SET created_by = NULL WHERE created_by = ?").run(targetUserId);
    db.prepare("UPDATE schema_versions SET created_by = NULL WHERE created_by = ?").run(targetUserId);

    // Clean up personal isolated preferences, notes, and comments
    db.prepare("DELETE FROM user_preferences WHERE user_id = ?").run(targetUserId);
    db.prepare("DELETE FROM catalog_user_notes WHERE user_id = ?").run(targetUserId);
    db.prepare("DELETE FROM catalog_comments WHERE user_id = ?").run(targetUserId);

    // Delete user from users table
    db.prepare("DELETE FROM users WHERE id = ?").run(targetUserId);

    return { success: true };
  } catch (err: any) {
    console.error("deleteUser error:", err);
    return { success: false, error: "Failed to delete user account", status: 500 };
  }
}

/**
 * Batch deletes multiple users by an admin.
 * Protects against:
 * - Admin deleting their own account while logged in (filtered out)
 * - Deleting all remaining administrator accounts (at least 1 admin must remain)
 */
export function deleteUsersBatch(
  targetUserIds: string[],
  callerAdminId: string
): { success: true; deletedCount: number } | { success: false; error: string; status: number } {
  const caller = db.prepare("SELECT id, role FROM users WHERE id = ?").get(callerAdminId) as any;
  if (!caller || caller.role !== "admin") {
    return { success: false, error: "Forbidden: Admin privileges required", status: 403 };
  }

  // Filter out caller's own ID
  const validIds = Array.from(new Set(targetUserIds.filter((id) => id && id !== callerAdminId)));
  if (validIds.length === 0) {
    return { success: false, error: "No eligible users selected for deletion", status: 400 };
  }

  // Check how many admins remain after this deletion
  const placeholders = validIds.map(() => "?").join(",");
  const adminCountQuery = `SELECT COUNT(*) as count FROM users WHERE role = 'admin' AND id NOT IN (${placeholders})`;
  const remainingAdmins = db.prepare(adminCountQuery).get(...validIds) as { count: number };
  if (!remainingAdmins || remainingAdmins.count === 0) {
    return { success: false, error: "Cannot delete accounts: at least one administrator account must remain", status: 400 };
  }

  let deletedCount = 0;
  for (const id of validIds) {
    const res = deleteUser(id, callerAdminId);
    if (res.success) {
      deletedCount++;
    }
  }

  return { success: true, deletedCount };
}



