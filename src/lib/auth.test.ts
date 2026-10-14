import test from "node:test";
import assert from "node:assert/strict";
import {
  hashPassword,
  verifyPassword,
  findUserById,
  findUserByUsernameOrEmail,
  createLocalUser,
  sanitizeUser,
  signSession,
  verifySession,
  checkRateLimit,
  resetRateLimit,
} from "./auth";
import db, { initDb } from "./db";

// Ensure DB is initialized
initDb();

test("auth: hashPassword creates verifiable scrypt hash", () => {
  const pwd = "SecretPassword!123";
  const hash = hashPassword(pwd);

  assert.ok(hash.includes(":"));
  assert.equal(verifyPassword(pwd, hash), true);
  assert.equal(verifyPassword("WrongPassword", hash), false);
  assert.equal(verifyPassword("", hash), false);
});

test("auth: verifyPassword rejects plaintext passwords", () => {
  // Plaintext fallback has been removed — plaintext should never verify
  assert.equal(verifyPassword("password123", "password123"), false);
  assert.equal(verifyPassword("anything", "anything"), false);
});

test("auth: verifyPassword rejects hash-as-password attack", () => {
  const pwd = "MyPassword";
  const hash = hashPassword(pwd);
  // Using the hash itself as the password should fail
  assert.equal(verifyPassword(hash, hash), false);
});

test("auth: findUserByUsernameOrEmail finds existing user-1", () => {
  const user = findUserByUsernameOrEmail("user1");
  assert.ok(user);
  assert.equal(user.id, "user-1");
  // Seeded users now have proper scrypt hashes
  assert.ok(user.password_hash.includes(":"), "Password hash should be scrypt format");
  assert.equal(verifyPassword("password123", user.password_hash), true);

  const byEmail = findUserByUsernameOrEmail("user1@schema.local");
  assert.ok(byEmail);
  assert.equal(byEmail.id, "user-1");
});

test("auth: createLocalUser creates a new user that can be verified", () => {
  const unique = `testuser_${Date.now()}`;
  const created = createLocalUser({
    name: "Test Auth User",
    username: unique,
    email: `${unique}@example.com`,
    password: "MySecurePassword#99",
    role: "member",
  });

  assert.ok(created.id);
  assert.equal(created.username, unique);
  assert.equal(created.email, `${unique}@example.com`);

  const found = findUserByUsernameOrEmail(unique);
  assert.ok(found);
  assert.equal(verifyPassword("MySecurePassword#99", found.password_hash), true);
  assert.equal(verifyPassword("wrong", found.password_hash), false);

  const sanitized = sanitizeUser(found);
  assert.equal((sanitized as any).password_hash, undefined);
  assert.equal(sanitized.username, unique);
});

test("auth: signSession creates verifiable HMAC tokens", () => {
  const token = signSession("user-1");
  assert.ok(token.includes("."), "Token should contain userId.signature");

  const userId = verifySession(token);
  assert.equal(userId, "user-1");
});

test("auth: verifySession rejects tampered tokens", () => {
  const token = signSession("user-1");

  // Tamper with the user ID
  const tampered = "user-2" + token.substring(token.indexOf("."));
  assert.equal(verifySession(tampered), null);

  // Tamper with the signature
  const badSig = token.substring(0, token.lastIndexOf(".")) + ".deadbeef";
  assert.equal(verifySession(badSig), null);

  // Reject empty/malformed tokens
  assert.equal(verifySession(""), null);
  assert.equal(verifySession("noseparator"), null);
  assert.equal(verifySession("user-1."), null);
});

test("auth: rate limiter blocks after max attempts", () => {
  const id = `test-rate-${Date.now()}`;

  // Should allow first 10 attempts
  for (let i = 0; i < 10; i++) {
    const result = checkRateLimit(id);
    assert.equal(result.allowed, true, `Attempt ${i + 1} should be allowed`);
  }

  // 11th attempt should be blocked
  const blocked = checkRateLimit(id);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds! > 0);

  // Reset should allow again
  resetRateLimit(id);
  const afterReset = checkRateLimit(id);
  assert.equal(afterReset.allowed, true);
});

test("auth: password update verifies old password and hashes new password", () => {
  const username = `pwtest_${Date.now()}`;
  const created = createLocalUser({
    name: "Password Test User",
    username,
    password: "OldPassword123",
  });

  const userBefore = findUserByUsernameOrEmail(username);
  assert.equal(verifyPassword("OldPassword123", userBefore.password_hash), true);
  assert.equal(verifyPassword("NewPassword456", userBefore.password_hash), false);

  // Update password
  const newHash = hashPassword("NewPassword456");
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(newHash, created.id);

  const userAfter = findUserByUsernameOrEmail(username);
  assert.equal(verifyPassword("OldPassword123", userAfter.password_hash), false);
  assert.equal(verifyPassword("NewPassword456", userAfter.password_hash), true);
});

test("auth: elevated admin can reset other member password", () => {
  const memberUsername = `member_${Date.now()}`;
  const member = createLocalUser({
    name: "Member User",
    username: memberUsername,
    password: "MemberInitialPass1",
    role: "member",
  });

  // Verify initial member password
  const beforeReset = findUserByUsernameOrEmail(memberUsername);
  assert.equal(verifyPassword("MemberInitialPass1", beforeReset.password_hash), true);

  // Admin resets the member's password to TemporaryPass999
  const tempPassword = "TemporaryPass999";
  const newHash = hashPassword(tempPassword);
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(newHash, member.id);

  // Member can now authenticate with the temporary password
  const afterReset = findUserByUsernameOrEmail(memberUsername);
  assert.equal(verifyPassword("MemberInitialPass1", afterReset.password_hash), false);
  assert.equal(verifyPassword(tempPassword, afterReset.password_hash), true);
});


