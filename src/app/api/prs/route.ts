import db from "@/lib/db";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import crypto from "crypto";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");
    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const prs = db.prepare(`
      SELECT 
        pr.id,
        pr.title,
        pr.description,
        pr.source_schema_id,
        pr.target_schema_id,
        pr.creator_id,
        pr.approver_id,
        pr.status,
        pr.created_at,
        pr.reviewed_at,
        u_creator.name as creator_name,
        u_creator.username as creator_username,
        u_approver.name as approver_name,
        u_approver.username as approver_username,
        s_source.name as source_name,
        s_target.name as target_name
      FROM pull_requests pr
      LEFT JOIN users u_creator ON pr.creator_id = u_creator.id
      LEFT JOIN users u_approver ON pr.approver_id = u_approver.id
      LEFT JOIN schemas s_source ON pr.source_schema_id = s_source.id
      LEFT JOIN schemas s_target ON pr.target_schema_id = s_target.id
      ORDER BY pr.created_at DESC
    `).all();

    return NextResponse.json(prs);
  } catch (error: any) {
    console.error("Failed to list PRs:", error);
    return NextResponse.json({ error: "Failed to list PRs" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { sourceSchemaId, targetSchemaId, title, description, approverId, items } = await req.json();
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized: Please log in first" }, { status: 401 });
    }

    if (!title || !title.trim()) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }

    if (!approverId) {
      return NextResponse.json({ error: "Approver is required" }, { status: 400 });
    }

    const sourceSchema = db.prepare("SELECT id, owner_id, forked_from_id FROM schemas WHERE id = ?").get(sourceSchemaId) as any;
    const effectiveTargetId = targetSchemaId || sourceSchema?.forked_from_id;
    const targetSchema = effectiveTargetId ? db.prepare("SELECT id, owner_id, forked_from_id FROM schemas WHERE id = ?").get(effectiveTargetId) as any : null;

    if (!sourceSchema || !targetSchema) {
      return NextResponse.json({ error: "Source or Target schema not found" }, { status: 404 });
    }

    const user = db.prepare("SELECT role FROM users WHERE id = ?").get(userId) as any;
    const isAdmin = user?.role === "admin";
    if (sourceSchema.owner_id !== userId && targetSchema.owner_id !== userId && !isAdmin) {
      return NextResponse.json({ error: "Forbidden: You don't have permission to propose PRs for these schemas" }, { status: 403 });
    }

    const approver = db.prepare("SELECT id FROM users WHERE id = ?").get(approverId);
    if (!approver) {
      return NextResponse.json({ error: "Selected approver does not exist" }, { status: 400 });
    }

    const prId = `pr-${crypto.randomUUID()}`;
    
    const insertPR = db.prepare(`
      INSERT INTO pull_requests (id, title, description, source_schema_id, target_schema_id, creator_id, approver_id, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'open')
    `);

    insertPR.run(prId, title.trim(), description?.trim() || "", sourceSchemaId, effectiveTargetId, userId, approverId);

    if (Array.isArray(items) && items.length > 0) {
      const insertItem = db.prepare(`
        INSERT INTO pull_request_items (id, pull_request_id, change_type, target_identifier, old_value, new_value, is_included)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of items) {
        insertItem.run(
          `pri-${crypto.randomUUID()}`,
          prId,
          item.changeType || "change",
          item.targetIdentifier || "item",
          item.oldValue ? String(item.oldValue) : null,
          item.newValue ? String(item.newValue) : null,
          item.isIncluded === false ? 0 : 1
        );
      }
    }

    return NextResponse.json({ success: true, prId });
  } catch (error: any) {
    console.error("Failed to create PR:", error);
    return NextResponse.json({ error: error?.message || "Failed to create PR" }, { status: 500 });
  }
}
