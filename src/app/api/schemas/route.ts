import db from "@/lib/db";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Authentication required to access schemas" }, { status: 401 });
    }

    // Fetch all public schemas and private schemas owned by the authenticated user
    const query = "SELECT id, name, description, visibility, is_source_of_truth, forked_from_id, owner_id, created_at, updated_at FROM schemas WHERE visibility = 'public' OR owner_id = ? ORDER BY is_source_of_truth DESC, created_at DESC";
    const schemas = db.prepare(query).all(userId);
    return NextResponse.json(schemas);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch schemas" }, { status: 500 });
  }
}
