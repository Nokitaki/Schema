import db from "@/lib/db";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; versionId: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: schemaId, versionId } = resolvedParams;
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");
    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const schema = db.prepare("SELECT * FROM schemas WHERE id = ?").get(schemaId) as any;
    if (!schema) {
      return NextResponse.json({ error: "Schema not found" }, { status: 404 });
    }

    if (schema.visibility === "private" && schema.owner_id !== userId) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 403 });
    }

    const targetVersion = db.prepare("SELECT * FROM schema_versions WHERE id = ? AND schema_id = ?").get(versionId, schemaId) as any;
    if (!targetVersion) {
      return NextResponse.json({ error: "Version not found" }, { status: 404 });
    }

    // 1. Create a safety snapshot of current state before restoration
    const maxRow = db.prepare("SELECT COALESCE(MAX(version_number), 0) as max_val FROM schema_versions WHERE schema_id = ?").get(schemaId) as { max_val: number };
    const nextNum = (maxRow?.max_val || 0) + 1;
    const safetyId = `v-${schemaId}-${nextNum}-pre-restore`;

    db.prepare(`
      INSERT INTO schema_versions (
        id, schema_id, version_number, name, description,
        source_dbml, layout_positions, pinned_tables, created_by, is_manual
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(
      safetyId,
      schemaId,
      nextNum,
      null,
      `Safety backup before restore of version #${targetVersion.version_number}`,
      schema.source_dbml,
      schema.layout_positions || null,
      schema.pinned_tables || null,
      userId
    );

    // 2. Overwrite active schema in schemas table
    db.prepare(`
      UPDATE schemas 
      SET 
        source_dbml = ?, 
        layout_positions = ?, 
        pinned_tables = ?, 
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      targetVersion.source_dbml,
      targetVersion.layout_positions || null,
      targetVersion.pinned_tables || null,
      schemaId
    );

    // 3. Log a restoration version checkpoint
    const restoreVersionNum = nextNum + 1;
    const restoreVersionId = `v-${schemaId}-${restoreVersionNum}-restored`;
    const label = targetVersion.name ? ` (${targetVersion.name})` : "";
    db.prepare(`
      INSERT INTO schema_versions (
        id, schema_id, version_number, name, description,
        source_dbml, layout_positions, pinned_tables, created_by, is_manual
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      restoreVersionId,
      schemaId,
      restoreVersionNum,
      `Restored: ${targetVersion.name || `v${targetVersion.version_number}`}`,
      `Restored state from version #${targetVersion.version_number}${label}`,
      targetVersion.source_dbml,
      targetVersion.layout_positions || null,
      targetVersion.pinned_tables || null,
      userId
    );

    const updatedSchema = db.prepare("SELECT * FROM schemas WHERE id = ?").get(schemaId) as any;

    return NextResponse.json({
      success: true,
      message: `Successfully restored schema to version #${targetVersion.version_number}`,
      restored_schema: updatedSchema,
      target_version: targetVersion,
    });
  } catch (error: any) {
    console.error("Failed to restore schema version:", error);
    return NextResponse.json({ error: error.message || "Failed to restore schema version" }, { status: 500 });
  }
}
