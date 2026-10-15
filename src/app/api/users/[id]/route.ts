import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession, updateUsername, updateUserProfile, updateUserRole, deleteUser } from "@/lib/auth";
import db from "@/lib/db";

export async function GET(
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
      return NextResponse.json({ error: "Invalid session" }, { status: 401 });
    }

    const user = db
      .prepare("SELECT id, name, username, role, auth_provider FROM users WHERE id = ?")
      .get(targetUserId) as any;

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json(user);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch user" }, { status: 500 });
  }
}

export async function PATCH(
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
      return NextResponse.json({ error: "Invalid session" }, { status: 401 });
    }

    const caller = db.prepare("SELECT id, role FROM users WHERE id = ?").get(callerId) as any;
    if (!caller) {
      return NextResponse.json({ error: "Caller not found" }, { status: 401 });
    }

    // Caller can update themselves, or admin can update other users
    const isSelf = callerId === targetUserId;
    const isAdmin = caller.role === "admin";

    if (!isSelf && !isAdmin) {
      return NextResponse.json(
        { error: "Forbidden: You do not have permission to edit this user's profile" },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { name, username, role } = body;

    if (name === undefined && username === undefined && role === undefined) {
      return NextResponse.json({ error: "Please provide a name, username, or role to update" }, { status: 400 });
    }

    let updatedUser: any = null;

    // Handle role update
    if (role !== undefined) {
      if (!isAdmin) {
        return NextResponse.json(
          { error: "Forbidden: Admin privileges required to change user roles" },
          { status: 403 }
        );
      }

      const roleResult = updateUserRole(targetUserId, role, callerId);
      if (!roleResult.success) {
        return NextResponse.json({ error: roleResult.error }, { status: roleResult.status });
      }
      updatedUser = roleResult.user;

      if (name === undefined && username === undefined) {
        return NextResponse.json({
          success: true,
          user: roleResult.user,
          message: `User role successfully updated to ${roleResult.user.role}`,
        });
      }
    }

    if (name !== undefined || username !== undefined) {
      const result = updateUserProfile(targetUserId, { name, username });
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      updatedUser = result.user;
    }

    return NextResponse.json({
      success: true,
      user: updatedUser,
      message: "User profile updated successfully",
    });
  } catch (error) {
    console.error("PATCH /api/users/[id] error:", error);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}

export async function DELETE(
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
      return NextResponse.json({ error: "Invalid session" }, { status: 401 });
    }

    const result = deleteUser(targetUserId, callerId);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      success: true,
      message: "User account deleted successfully",
    });
  } catch (error) {
    console.error("DELETE /api/users/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete user" }, { status: 500 });
  }
}

