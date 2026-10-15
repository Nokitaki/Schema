import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession, updateUserProfile } from "@/lib/auth";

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
    const { name, username } = body;

    if (name === undefined && username === undefined) {
      return NextResponse.json({ error: "Please provide a name or username to update" }, { status: 400 });
    }

    const result = updateUserProfile(userId, { name, username });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      success: true,
      user: result.user,
      message: "Profile updated successfully",
    });
  } catch (error) {
    console.error("PATCH /api/auth/profile error:", error);
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
  }
}
