import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import { getUserCatalogNote, upsertUserCatalogNote } from "@/lib/db";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const note = getUserCatalogNote(id, userId);
    return NextResponse.json({ catalogItemId: id, userId, note });
  } catch (error) {
    console.error("GET /api/catalog/[id]/note error:", error);
    return NextResponse.json({ error: "Failed to get user note" }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json();
    const note = typeof body.note === "string" ? body.note : "";

    const saved = upsertUserCatalogNote(id, userId, note);
    return NextResponse.json({ catalogItemId: id, userId, note: saved, success: true });
  } catch (error) {
    console.error("PUT /api/catalog/[id]/note error:", error);
    return NextResponse.json({ error: "Failed to save user note" }, { status: 500 });
  }
}
