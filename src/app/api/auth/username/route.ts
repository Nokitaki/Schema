import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession, updateUsername } from "@/lib/auth";

export async function PATCH(req: Request) {
  try {
    const cookieStore = await cookies();
    const sessionToken = cookieStore.get("session_user_id")?.value;

    if (!sessionToken) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const userId = verifySession(sessionToken);
    if (!userId) {
      return NextResponse.json({ error: "Invalid or expired session" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { username } = body;

    if (!username || typeof username !== "string") {
      return NextResponse.json({ error: "Username is required" }, { status: 400 });
    }

    const result = updateUsername(userId, username);

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      success: true,
      user: result.user,
      message: `Username successfully updated to @${result.user.username}`,
    });
  } catch (error) {
    console.error("PATCH /api/auth/username error:", error);
    return NextResponse.json({ error: "Failed to update username" }, { status: 500 });
  }
}
