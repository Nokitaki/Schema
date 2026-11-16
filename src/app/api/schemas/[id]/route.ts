import db from "@/lib/db";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const resolvedParams = await params;
    const schemaId = resolvedParams.id;
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Authentication required to access this schema" }, { status: 401 });
    }

    const schema = db.prepare("SELECT * FROM schemas WHERE id = ?").get(schemaId) as any;
    
    if (!schema) {
      return NextResponse.json({ error: "Schema not found" }, { status: 404 });
    }

    // Access control: if private, only owner can view
    if (schema.visibility === 'private' && schema.owner_id !== userId) {
      return NextResponse.json({ error: "Unauthorized access to private schema" }, { status: 403 });
    }

    return NextResponse.json(schema);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch schema" }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const resolvedParams = await params;
    const schemaId = resolvedParams.id;
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const schema = db.prepare("SELECT * FROM schemas WHERE id = ?").get(schemaId) as any;
    
    if (!schema) {
      return NextResponse.json({ error: "Schema not found" }, { status: 404 });
    }

    if (schema.owner_id !== userId) {
      return NextResponse.json({ error: "Only the owner can delete this schema" }, { status: 403 });
    }

    if (schema.is_source_of_truth === 1) {
      return NextResponse.json({ error: "Cannot delete a canonical source of truth schema" }, { status: 400 });
    }

    db.prepare("DELETE FROM schemas WHERE id = ?").run(schemaId);

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: "Failed to delete schema" }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const resolvedParams = await params;
    const schemaId = resolvedParams.id;
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");
    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const schema = db.prepare("SELECT * FROM schemas WHERE id = ?").get(schemaId) as any;
    if (!schema) {
      return NextResponse.json({ error: "Schema not found" }, { status: 404 });
    }

    const user = db.prepare("SELECT role FROM users WHERE id = ?").get(userId) as any;
    const isAdmin = user?.role === "admin";

    if (schema.visibility === "private" && schema.owner_id !== userId) {
      return NextResponse.json({ error: "Only the owner can update a private schema" }, { status: 403 });
    }

    if (schema.owner_id !== userId && !isAdmin) {
      return NextResponse.json({ error: "Only the owner or an admin can update this schema" }, { status: 403 });
    }

    const body = await request.json();
    const { source_dbml, name, description, pinned_tables, layout_positions } = body;

    const updates: string[] = [];
    const values: any[] = [];

    if (source_dbml !== undefined) {
      if (typeof source_dbml !== "string" || source_dbml.trim() === "undefined") {
        return NextResponse.json({ error: "Invalid source_dbml content" }, { status: 400 });
      }
      if (Buffer.byteLength(source_dbml, "utf8") > 2 * 1024 * 1024) {
        return NextResponse.json({ error: "DBML source exceeds 2 MB limit" }, { status: 413 });
      }
      updates.push("source_dbml = ?");
      values.push(source_dbml);
    }

    if (name !== undefined) {
      if (!name.trim()) {
        return NextResponse.json({ error: "Schema name cannot be empty" }, { status: 400 });
      }
      updates.push("name = ?");
      values.push(name.trim());
    }

    if (description !== undefined) {
      updates.push("description = ?");
      values.push(description.trim());
    }

    if (pinned_tables !== undefined) {
      updates.push("pinned_tables = ?");
      values.push(typeof pinned_tables === "string" ? pinned_tables : JSON.stringify(pinned_tables));
    }

    if (layout_positions !== undefined) {
      updates.push("layout_positions = ?");
      values.push(typeof layout_positions === "string" ? layout_positions : JSON.stringify(layout_positions));
    }

    if (updates.length > 0) {
      updates.push("updated_at = CURRENT_TIMESTAMP");
      values.push(schemaId);
      db.prepare(`UPDATE schemas SET ${updates.join(", ")} WHERE id = ?`).run(...values);
    }

    const updated = db.prepare("SELECT * FROM schemas WHERE id = ?").get(schemaId);
    return NextResponse.json({ success: true, schema: updated });
  } catch (error: any) {
    console.error("Failed to update schema:", error);
    return NextResponse.json({ error: error?.message || "Failed to update schema" }, { status: 500 });
  }
}
