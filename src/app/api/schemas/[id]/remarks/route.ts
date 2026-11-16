import db from "@/lib/db";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import crypto from "crypto";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const resolvedParams = await params;
    const schemaId = resolvedParams.id;
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");
    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const schema = db.prepare("SELECT visibility, owner_id FROM schemas WHERE id = ?").get(schemaId) as any;
    if (!schema) {
      return NextResponse.json({ error: "Schema not found" }, { status: 404 });
    }
    if (schema.visibility === "private" && schema.owner_id !== userId) {
      return NextResponse.json({ error: "Unauthorized access to private schema remarks" }, { status: 403 });
    }

    const remarks = db.prepare("SELECT * FROM schema_remarks WHERE schema_id = ?").all(schemaId);
    return NextResponse.json(remarks);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch remarks" }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const resolvedParams = await params;
    const schemaId = resolvedParams.id;
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const schema = db.prepare("SELECT owner_id FROM schemas WHERE id = ?").get(schemaId) as any;
    if (!schema || schema.owner_id !== userId) {
      return NextResponse.json({ error: "Forbidden: You can only add remarks to your own schemas" }, { status: 403 });
    }

    const { targetType, targetName, remarkText } = await request.json();

    const tableName = targetType === "field" ? targetName.split(".")[0] : targetName;
    const fieldName = targetType === "field" ? targetName.split(".")[1] || "" : "";

    if (remarkText && remarkText.trim()) {
      const remarkId = `remark-${crypto.randomUUID()}`;
      const stmt = db.prepare(`
        INSERT INTO schema_remarks (id, schema_id, target_type, table_name, field_name, remark, updated_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(schema_id, target_type, table_name, field_name) DO UPDATE SET
        remark = excluded.remark,
        updated_by = excluded.updated_by,
        updated_at = CURRENT_TIMESTAMP
      `);
      stmt.run(remarkId, schemaId, targetType, tableName, fieldName, remarkText.trim(), userId);
    } else {
      // If remark text is empty, delete the remark
      const stmt = db.prepare(`
        DELETE FROM schema_remarks
        WHERE schema_id = ? AND target_type = ? AND table_name = ? AND field_name = ?
      `);
      stmt.run(schemaId, targetType, tableName, fieldName);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to save remark:", error);
    return NextResponse.json({ error: "Failed to save remark" }, { status: 500 });
  }
}
