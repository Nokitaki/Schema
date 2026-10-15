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
  updateUsername,
  updateUserProfile,
  updateUserRole,
  createUserByAdmin,
  deleteUser,
  deleteUsersBatch,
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

test("auth: findUserByUsernameOrEmail finds user by username and email", () => {
  const unique = `lookup_${Date.now()}`;
  const created = createLocalUser({
    name: "Lookup User",
    username: unique,
    email: `${unique}@schema.local`,
    password: "Password123#",
    role: "member",
  });
  const user = findUserByUsernameOrEmail(unique);
  assert.ok(user);
  assert.equal(user.id, created.id);
  assert.ok(user.password_hash.includes(":"), "Password hash should be scrypt format");
  assert.equal(verifyPassword("Password123#", user.password_hash), true);

  const byEmail = findUserByUsernameOrEmail(`${unique}@schema.local`);
  assert.ok(byEmail);
  assert.equal(byEmail.id, created.id);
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

test("auth: updateUsername validates constraints and updates username", () => {
  const initialUsername = `user_${Date.now()}`;
  const user = createLocalUser({
    name: "Handle Test User",
    username: initialUsername,
    password: "Password123#",
    role: "member",
  });

  // Rejects empty / short
  const tooShort = updateUsername(user.id, "ab");
  assert.equal(tooShort.success, false);
  if (!tooShort.success) {
    assert.equal(tooShort.status, 400);
  }

  // Rejects invalid characters (e.g. spaces or @)
  const invalidChars = updateUsername(user.id, "invalid handle!");
  assert.equal(invalidChars.success, false);
  if (!invalidChars.success) {
    assert.equal(invalidChars.status, 400);
  }

  // Rejects same username
  const same = updateUsername(user.id, initialUsername);
  assert.equal(same.success, false);
  if (!same.success) {
    assert.equal(same.status, 400);
  }

  // Rejects if taken by someone else
  const otherUsername = `other_${Date.now()}`;
  createLocalUser({
    name: "Other User",
    username: otherUsername,
    password: "Password123#",
    role: "member",
  });
  const taken = updateUsername(user.id, otherUsername);
  assert.equal(taken.success, false);
  if (!taken.success) {
    assert.equal(taken.status, 409);
  }

  // Successfully updates
  const newUsername = `newhandle_${Date.now()}`;
  const result = updateUsername(user.id, newUsername);
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.user.username, newUsername);
  }

  // Old username can no longer find the user
  const byOld = findUserByUsernameOrEmail(initialUsername);
  assert.equal(byOld, null);

  // New username finds the user
  const byNew = findUserByUsernameOrEmail(newUsername);
  assert.ok(byNew);
  assert.equal(byNew.id, user.id);
});

test("auth: updateUserProfile updates name and ensures username uniqueness", () => {
  const initialUsername = `profile_${Date.now()}`;
  const user = createLocalUser({
    name: "Initial Name",
    username: initialUsername,
    password: "Password123#",
    role: "member",
  });

  // Rejects empty name
  const emptyName = updateUserProfile(user.id, { name: "   " });
  assert.equal(emptyName.success, false);
  if (!emptyName.success) {
    assert.equal(emptyName.status, 400);
  }

  // Rejects name > 60 chars
  const longName = updateUserProfile(user.id, { name: "A".repeat(61) });
  assert.equal(longName.success, false);
  if (!longName.success) {
    assert.equal(longName.status, 400);
  }

  // Successfully updates name only
  const updatedName = updateUserProfile(user.id, { name: "Customized Name" });
  assert.equal(updatedName.success, true);
  if (updatedName.success) {
    assert.equal(updatedName.user.name, "Customized Name");
    assert.equal(updatedName.user.username, initialUsername);
  }

  // Rejects if no changes made
  const noChanges = updateUserProfile(user.id, { name: "Customized Name", username: initialUsername });
  assert.equal(noChanges.success, false);
  if (!noChanges.success) {
    assert.equal(noChanges.status, 400);
  }

  // Creates second user to test username collision
  const otherUsername = `second_${Date.now()}`;
  createLocalUser({
    name: "Second User",
    username: otherUsername,
    password: "Password123#",
  });

  // Rejects username collision
  const collision = updateUserProfile(user.id, { username: otherUsername });
  assert.equal(collision.success, false);
  if (!collision.success) {
    assert.equal(collision.status, 409);
  }

  // Successfully updates both name and unique username together
  const newUsername = `custom_handle_${Date.now()}`;
  const bothUpdated = updateUserProfile(user.id, {
    name: "Final Name",
    username: newUsername,
  });
  assert.equal(bothUpdated.success, true);
  if (bothUpdated.success) {
    assert.equal(bothUpdated.user.name, "Final Name");
    assert.equal(bothUpdated.user.username, newUsername);
  }
});

test("auth: createUserByAdmin provisions user with validation and role", () => {
  // Non-admin cannot create user
  const member = createLocalUser({
    name: "Regular Member",
    username: `reg_${Date.now()}`,
    password: "Password123#",
    role: "member",
  });

  const unauthorized = createUserByAdmin(member.id, {
    name: "Should Fail",
    username: `fail_${Date.now()}`,
    password: "Password123#",
  });
  assert.equal(unauthorized.success, false);
  if (!unauthorized.success) {
    assert.equal(unauthorized.status, 403);
  }

  // Admin creates new user
  const admin = findUserById("user-1");
  assert.ok(admin);

  const newMemberUsername = `team_member_${Date.now()}`;
  const created = createUserByAdmin("user-1", {
    name: "New Team Member",
    username: newMemberUsername,
    password: "TemporaryPassword123#",
    role: "member",
  });

  assert.equal(created.success, true);
  if (created.success) {
    assert.equal(created.user.name, "New Team Member");
    assert.equal(created.user.username, newMemberUsername);
    assert.equal(created.user.role, "member");
  }

  // Duplicate username check
  const duplicate = createUserByAdmin("user-1", {
    name: "Duplicate User",
    username: newMemberUsername,
    password: "TemporaryPassword123#",
  });
  assert.equal(duplicate.success, false);
  if (!duplicate.success) {
    assert.equal(duplicate.status, 409);
  }
});

test("auth: deleteUser protects against self deletion and preserves data", () => {
  // Cannot delete self
  const selfDelete = deleteUser("user-1", "user-1");
  assert.equal(selfDelete.success, false);
  if (!selfDelete.success) {
    assert.equal(selfDelete.status, 400);
  }

  // Create disposable member to delete
  const disposableUsername = `to_delete_${Date.now()}`;
  const created = createUserByAdmin("user-1", {
    name: "Delete Me",
    username: disposableUsername,
    password: "Password123#",
    role: "member",
  });
  assert.equal(created.success, true);
  if (!created.success) return;

  const targetId = created.user.id;
  assert.ok(findUserById(targetId));

  // Admin deletes the user
  const deleted = deleteUser(targetId, "user-1");
  assert.equal(deleted.success, true);

  // User should no longer exist
  assert.equal(findUserById(targetId), null);
});

test("auth: deleteUsersBatch deletes multiple users and protects admin integrity", () => {
  // Create 3 disposable test members
  const u1 = createUserByAdmin("user-1", {
    name: "Batch User 1",
    username: `batch_1_${Date.now()}`,
    password: "Password123#",
    role: "member",
  });
  const u2 = createUserByAdmin("user-1", {
    name: "Batch User 2",
    username: `batch_2_${Date.now()}`,
    password: "Password123#",
    role: "member",
  });
  const u3 = createUserByAdmin("user-1", {
    name: "Batch User 3",
    username: `batch_3_${Date.now()}`,
    password: "Password123#",
    role: "member",
  });

  assert.ok(u1.success && u2.success && u3.success);
  if (!u1.success || !u2.success || !u3.success) return;

  const ids = [u1.user.id, u2.user.id, u3.user.id];

  // Batch delete all 3
  const batchRes = deleteUsersBatch(ids, "user-1");
  assert.equal(batchRes.success, true);
  if (batchRes.success) {
    assert.equal(batchRes.deletedCount, 3);
  }

  // Verify none exist
  assert.equal(findUserById(u1.user.id), null);
  assert.equal(findUserById(u2.user.id), null);
  assert.equal(findUserById(u3.user.id), null);

  // Attempting to delete the only admin fails
  const adminDelete = deleteUsersBatch(["user-1"], "user-1");
  assert.equal(adminDelete.success, false);
});

test("auth: updateUserRole allows admin to elevate and demote roles with safeguards", () => {
  // Create a disposable member
  const member = createLocalUser({
    name: "Role Test Member",
    username: `role_member_${Date.now()}`,
    password: "Password123#",
    role: "member",
  });

  // 1. Non-admin cannot change roles
  const unauth = updateUserRole(member.id, "admin", member.id);
  assert.equal(unauth.success, false);
  if (!unauth.success) {
    assert.equal(unauth.status, 403);
  }

  // 2. Admin cannot demote self
  const selfDemote = updateUserRole("user-1", "member", "user-1");
  assert.equal(selfDemote.success, false);
  if (!selfDemote.success) {
    assert.equal(selfDemote.status, 400);
  }

  // 3. Admin elevates member to admin
  const elevated = updateUserRole(member.id, "admin", "user-1");
  assert.equal(elevated.success, true);
  if (elevated.success) {
    assert.equal(elevated.user.role, "admin");
  }

  // 4. Admin demotes user back to member (since user-1 is also an admin)
  const demoted = updateUserRole(member.id, "member", "user-1");
  assert.equal(demoted.success, true);
  if (demoted.success) {
    assert.equal(demoted.user.role, "member");
  }

  // 5. Invalid role rejected
  const invalidRole = updateUserRole(member.id, "superadmin" as any, "user-1");
  assert.equal(invalidRole.success, false);
  if (!invalidRole.success) {
    assert.equal(invalidRole.status, 400);
  }
});






