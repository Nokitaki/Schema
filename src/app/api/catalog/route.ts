import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import { getCatalogItems, upsertCatalogItem } from "@/lib/db";

export async function GET(req: Request) {
  try {
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    const url = new URL(req.url);
    const schemaId = url.searchParams.get("schemaId") || undefined;
    const query = url.searchParams.get("q") || undefined;
    const category = url.searchParams.get("category") || undefined;

    const items = getCatalogItems({
      schemaId,
      query,
      category,
      userId: userId || undefined,
    });

    return NextResponse.json(items);
  } catch (error) {
    console.error("GET /api/catalog error:", error);
    return NextResponse.json({ error: "Failed to fetch catalog items" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json();
    if (!body.title || !body.title.trim()) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }
    if (!body.sql_query || !body.sql_query.trim()) {
      return NextResponse.json({ error: "SQL query is required" }, { status: 400 });
    }

    const item = upsertCatalogItem({
      ...body,
      created_by: userId,
    });

    return NextResponse.json(item, { status: 201 });
  } catch (error) {
    console.error("POST /api/catalog error:", error);
    return NextResponse.json({ error: "Failed to create catalog recipe" }, { status: 500 });
  }
}
