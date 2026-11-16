import db, { type SchemaVersionRecord } from "@/lib/db";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const schemaId = resolvedParams.id;
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");
    if (!userId) {
      return NextResponse.json({ error: "Authentication required to access schema versions" }, { status: 401 });
    }

    const schema = db.prepare("SELECT id, name, visibility, owner_id FROM schemas WHERE id = ?").get(schemaId) as any;
    if (!schema) {
      return NextResponse.json({ error: "Schema not found" }, { status: 404 });
    }

    if (schema.visibility === "private" && schema.owner_id !== userId) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 403 });
    }

    const rows = db.prepare(`
      SELECT 
        v.id, 
        v.schema_id, 
        v.version_number, 
        v.name, 
        v.description,
        v.source_dbml, 
        v.layout_positions, 
        v.pinned_tables,
        v.created_by, 
        u.name as created_by_name, 
        v.is_manual, 
        v.created_at
      FROM schema_versions v
      LEFT JOIN users u ON v.created_by = u.id
      WHERE v.schema_id = ?
      ORDER BY v.version_number DESC
    `).all(schemaId) as any[];

    const versions = rows.map((r) => {
      // Extract table count estimate from source_dbml without heavy parsing
      const matches = r.source_dbml.match(/(?:^|\n)\s*Table\s+(?:["'][^"']+["']|[A-Za-z0-9_.:]+)/gi);
      const tableCount = matches ? matches.length : 0;
      return {
        ...r,
        is_manual: Boolean(r.is_manual),
        table_count: tableCount,
        char_count: r.source_dbml.length,
      };
    });

    return NextResponse.json({ versions });
  } catch (error: any) {
    console.error("Failed to list schema versions:", error);
    return NextResponse.json({ error: "Failed to list schema versions" }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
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

    if (schema.visibility === "private" && schema.owner_id !== userId) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 403 });
    }

    const body = await request.json();
    const {
      name = null,
      description = "Checkpoint saved",
      source_dbml = schema.source_dbml,
      layout_positions = schema.layout_positions,
      pinned_tables = schema.pinned_tables,
      is_manual = false,
    } = body;

    if (source_dbml === undefined || typeof source_dbml !== "string" || source_dbml === "undefined") {
      return NextResponse.json({ error: "Valid source_dbml is required for version snapshot" }, { status: 400 });
    }
    if (Buffer.byteLength(source_dbml, "utf8") > 2 * 1024 * 1024) {
      return NextResponse.json({ error: "DBML source exceeds 2 MB limit" }, { status: 413 });
    }

    // Get next version number
    const maxRow = db.prepare("SELECT COALESCE(MAX(version_number), 0) as max_val FROM schema_versions WHERE schema_id = ?").get(schemaId) as { max_val: number };
    const nextVersionNumber = (maxRow?.max_val || 0) + 1;
    const versionId = `v-${schemaId}-${nextVersionNumber}-${Date.now().toString(36)}`;

    // Avoid duplicate checkpoints if the last version has identical source_dbml, layout, and was created within 30 seconds
    const lastVersion = db.prepare(`
      SELECT source_dbml, layout_positions, pinned_tables, created_at 
      FROM schema_versions 
      WHERE schema_id = ? 
      ORDER BY version_number DESC 
      LIMIT 1
    `).get(schemaId) as any;

    if (
      !is_manual &&
      lastVersion &&
      lastVersion.source_dbml === source_dbml &&
      lastVersion.layout_positions === (typeof layout_positions === "string" ? layout_positions : JSON.stringify(layout_positions || {}))
    ) {
      // Content is identical, skip creating redundant duplicate auto-snapshot
      return NextResponse.json({ message: "Content unchanged; version skipped", skipped: true });
    }

    const finalLayout = typeof layout_positions === "string" ? layout_positions : JSON.stringify(layout_positions || {});
    const finalPinned = typeof pinned_tables === "string" ? pinned_tables : JSON.stringify(pinned_tables || {});

    db.prepare(`
      INSERT INTO schema_versions (
        id, schema_id, version_number, name, description, 
        source_dbml, layout_positions, pinned_tables, created_by, is_manual
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      versionId,
      schemaId,
      nextVersionNumber,
      name,
      description,
      source_dbml,
      finalLayout,
      finalPinned,
      userId,
      is_manual ? 1 : 0
    );

    // Prune auto-saved versions beyond 50 per schema (never delete manual/named versions)
    try {
      const autoCountRow = db.prepare("SELECT COUNT(*) as count FROM schema_versions WHERE schema_id = ? AND is_manual = 0").get(schemaId) as { count: number };
      const autoCount = autoCountRow?.count || 0;
      if (autoCount > 50) {
        const deleteCount = autoCount - 50;
        db.prepare(`
          DELETE FROM schema_versions 
          WHERE id IN (
            SELECT id FROM schema_versions 
            WHERE schema_id = ? AND is_manual = 0 
            ORDER BY version_number ASC 
            LIMIT ?
          )
        `).run(schemaId, deleteCount);
      }
    } catch (pruneErr) {
      console.warn("Pruning warning:", pruneErr);
    }

    const created = db.prepare(`
      SELECT v.*, u.name as created_by_name 
      FROM schema_versions v
      LEFT JOIN users u ON v.created_by = u.id
      WHERE v.id = ?
    `).get(versionId) as any;

    return NextResponse.json({
      success: true,
      version: {
        ...created,
        is_manual: Boolean(created.is_manual),
      },
    }, { status: 201 });
  } catch (error: any) {
    console.error("Failed to create schema version:", error);
    return NextResponse.json({ error: error.message || "Failed to create schema version" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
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

    if (schema.visibility === "private" && schema.owner_id !== userId) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 403 });
    }

    // Delete all existing backup versions for this schema
    db.prepare("DELETE FROM schema_versions WHERE schema_id = ?").run(schemaId);

    // Re-seed a clean fresh v1.0 Baseline version representing the active schema
    const baselineId = `v-${schemaId}-1-${Date.now().toString(36)}`;
    const layout = schema.layout_positions || "{}";
    const pinned = schema.pinned_tables || "{}";

    db.prepare(`
      INSERT INTO schema_versions (
        id, schema_id, version_number, name, description, 
        source_dbml, layout_positions, pinned_tables, created_by, is_manual
      ) VALUES (?, ?, 1, 'Baseline v1.0', 'Initial baseline after resetting backups', ?, ?, ?, ?, 1)
    `).run(baselineId, schemaId, schema.source_dbml, layout, pinned, userId);

    const baseline = db.prepare(`
      SELECT v.*, u.name as created_by_name 
      FROM schema_versions v
      LEFT JOIN users u ON v.created_by = u.id
      WHERE v.id = ?
    `).get(baselineId) as any;

    return NextResponse.json({
      success: true,
      message: "All backup versions removed. Reset to fresh Baseline v1.0.",
      baseline: {
        ...baseline,
        is_manual: Boolean(baseline.is_manual),
      },
    });
  } catch (error: any) {
    console.error("Failed to reset schema versions:", error);
    return NextResponse.json({ error: error.message || "Failed to reset schema versions" }, { status: 500 });
  }
}
