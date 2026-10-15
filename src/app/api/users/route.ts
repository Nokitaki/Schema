import db from "@/lib/db";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession, createUserByAdmin, deleteUsersBatch } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const users = db
      .prepare("SELECT id, name, username, role, auth_provider FROM users ORDER BY created_at ASC")
      .all();
    return NextResponse.json(users, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch users" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const sessionToken = cookieStore.get("session_user_id")?.value;

    if (!sessionToken) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const callerId = verifySession(sessionToken);
    if (!callerId) {
      return NextResponse.json({ error: "Invalid session" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const result = createUserByAdmin(callerId, body);

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(
      {
        success: true,
        user: result.user,
        message: "User created successfully",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/users error:", error);
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const cookieStore = await cookies();
    const sessionToken = cookieStore.get("session_user_id")?.value;

    if (!sessionToken) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const callerId = verifySession(sessionToken);
    if (!callerId) {
      return NextResponse.json({ error: "Invalid session" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { ids } = body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ error: "No user IDs provided for deletion" }, { status: 400 });
    }

    const result = deleteUsersBatch(ids, callerId);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      success: true,
      deletedCount: result.deletedCount,
      message: `Successfully deleted ${result.deletedCount} user accounts`,
    });
  } catch (error) {
    console.error("DELETE /api/users batch error:", error);
    return NextResponse.json({ error: "Failed to delete users" }, { status: 500 });
  }
}


