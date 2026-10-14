import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import { getCatalogItemById, upsertCatalogItem, deleteCatalogItem } from "@/lib/db";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    const item = getCatalogItemById(id, userId || undefined);
    if (!item) {
      return NextResponse.json({ error: "Catalog item not found" }, { status: 404 });
    }

    return NextResponse.json(item);
  } catch (error) {
    console.error("GET /api/catalog/[id] error:", error);
    return NextResponse.json({ error: "Failed to fetch catalog item" }, { status: 500 });
  }
}

export async function PATCH(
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

    const existing = getCatalogItemById(id, userId);
    if (!existing) {
      return NextResponse.json({ error: "Catalog item not found" }, { status: 404 });
    }

    const body = await req.json();
    const updated = upsertCatalogItem({
      ...existing,
      ...body,
      id,
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/catalog/[id] error:", error);
    return NextResponse.json({ error: "Failed to update catalog item" }, { status: 500 });
  }
}

export async function DELETE(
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

    const deleted = deleteCatalogItem(id);
    if (!deleted) {
      return NextResponse.json({ error: "Catalog item not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error("DELETE /api/catalog/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete catalog item" }, { status: 500 });
  }
}
