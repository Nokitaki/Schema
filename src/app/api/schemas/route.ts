import db from "@/lib/db";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const userId = cookieStore.get("session_user_id")?.value;

    // Fetch all public schemas, and private schemas if owned by current user
    let query = "SELECT id, name, description, visibility, is_source_of_truth, forked_from_id, owner_id, created_at, updated_at FROM schemas WHERE visibility = 'public'";
    const params: string[] = [];

    if (userId) {
      query += " OR owner_id = ?";
      params.push(userId);
    }

    query += " ORDER BY is_source_of_truth DESC, created_at DESC";

    const schemas = db.prepare(query).all(...params);
    return NextResponse.json(schemas);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch schemas" }, { status: 500 });
  }
}
