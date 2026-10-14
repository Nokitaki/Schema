import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession, hashPassword } from "@/lib/auth";
import db from "@/lib/db";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: targetUserId } = await params;
    const cookieStore = await cookies();
    const sessionToken = cookieStore.get("session_user_id")?.value;

    if (!sessionToken) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const callerId = verifySession(sessionToken);
    if (!callerId) {
      return NextResponse.json({ error: "Invalid or expired session" }, { status: 401 });
    }

    // Verify caller has elevated admin role
    const caller = db.prepare("SELECT id, role FROM users WHERE id = ?").get(callerId) as any;
    if (!caller || caller.role !== "admin") {
      return NextResponse.json(
        { error: "Forbidden: Elevated admin privileges are required to reset member passwords." },
        { status: 403 }
      );
    }

    // Elevated admin can reset other accounts ONLY (not their own account through this endpoint)
    if (callerId === targetUserId) {
      return NextResponse.json(
        { error: "Admins cannot use administrative reset on their own account. Please use standard Change Password." },
        { status: 400 }
      );
    }

    const targetUser = db.prepare("SELECT id, name, username, auth_provider FROM users WHERE id = ?").get(targetUserId) as any;
    if (!targetUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (targetUser.auth_provider === "microsoft") {
      return NextResponse.json(
        { error: "Cannot reset password for Microsoft SSO accounts. These must be managed in Azure AD / Microsoft Entra ID." },
        { status: 400 }
      );
    }

    const body = await req.json();
    const { newPassword } = body;

    if (!newPassword || typeof newPassword !== "string" || newPassword.length < 6) {
      return NextResponse.json(
        { error: "New password must be a string of at least 6 characters" },
        { status: 400 }
      );
    }

    const newHash = hashPassword(newPassword);
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(newHash, targetUserId);

    return NextResponse.json({
      success: true,
      message: `Password for @${targetUser.username} (${targetUser.name}) was successfully reset.`,
      targetUserId,
      targetUsername: targetUser.username,
    });
  } catch (error) {
    console.error("POST /api/users/[id]/reset-password error:", error);
    return NextResponse.json({ error: "Failed to reset password" }, { status: 500 });
  }
}
