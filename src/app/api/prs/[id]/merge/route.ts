import db from "@/lib/db";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import crypto from "crypto";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized: Please log in first" }, { status: 401 });
    }

    const pr = db.prepare("SELECT * FROM pull_requests WHERE id = ?").get(id) as any;
    if (!pr) {
      return NextResponse.json({ error: "Pull request not found" }, { status: 404 });
    }

    if (pr.status !== "open") {
      return NextResponse.json({ error: `Cannot merge: PR is already ${pr.status}` }, { status: 400 });
    }

    const user = db.prepare("SELECT role FROM users WHERE id = ?").get(userId) as any;
    const isAdmin = user?.role === "admin";
    const isApprover = pr.approver_id === userId;

    if (!isAdmin && !isApprover) {
      return NextResponse.json({ error: "Forbidden: Only the assigned approver or admin can merge this PR" }, { status: 403 });
    }

    const sourceSchema = db.prepare("SELECT * FROM schemas WHERE id = ?").get(pr.source_schema_id) as any;
    const targetSchema = db.prepare("SELECT * FROM schemas WHERE id = ?").get(pr.target_schema_id) as any;

    if (!sourceSchema || !targetSchema) {
      return NextResponse.json({ error: "Source or Target schema no longer exists" }, { status: 404 });
    }

    // Apply the source DBML to the target schema
    db.prepare(`
      UPDATE schemas
      SET source_dbml = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(sourceSchema.source_dbml, targetSchema.id);

    // Sync remarks from source to target
    const sourceRemarks = db.prepare("SELECT * FROM schema_remarks WHERE schema_id = ?").all(sourceSchema.id) as any[];
    if (sourceRemarks.length > 0) {
      const upsertRemark = db.prepare(`
        INSERT INTO schema_remarks (id, schema_id, target_type, table_name, field_name, remark, updated_by, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(schema_id, target_type, table_name, field_name)
        DO UPDATE SET remark = excluded.remark, updated_by = excluded.updated_by, updated_at = CURRENT_TIMESTAMP
      `);

      for (const r of sourceRemarks) {
        upsertRemark.run(`rem-${crypto.randomUUID()}`, targetSchema.id, r.target_type, r.table_name, r.field_name, r.remark, userId);
      }
    }

    // Mark PR as approved/merged
    db.prepare(`
      UPDATE pull_requests
      SET status = 'approved', reviewed_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(pr.id);

    return NextResponse.json({
      success: true,
      message: `Successfully merged changes from "${sourceSchema.name}" into "${targetSchema.name}"!`
    });
  } catch (error: any) {
    console.error("Failed to merge PR:", error);
    return NextResponse.json({ error: "Failed to merge PR" }, { status: 500 });
  }
}
