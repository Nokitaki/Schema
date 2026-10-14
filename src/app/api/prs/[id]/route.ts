import db from "@/lib/db";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");
    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { id } = await params;
    const pr = db.prepare(`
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
        s_source.source_dbml as source_dbml,
        s_target.name as target_name,
        s_target.source_dbml as target_dbml
      FROM pull_requests pr
      LEFT JOIN users u_creator ON pr.creator_id = u_creator.id
      LEFT JOIN users u_approver ON pr.approver_id = u_approver.id
      LEFT JOIN schemas s_source ON pr.source_schema_id = s_source.id
      LEFT JOIN schemas s_target ON pr.target_schema_id = s_target.id
      WHERE pr.id = ?
    `).get(id) as any;

    if (!pr) {
      return NextResponse.json({ error: "Pull request not found" }, { status: 404 });
    }

    const items = db.prepare(`
      SELECT id, change_type, target_identifier, old_value, new_value, is_included
      FROM pull_request_items
      WHERE pull_request_id = ?
    `).all(id);

    return NextResponse.json({ ...pr, items });
  } catch (error: any) {
    console.error("Failed to get PR details:", error);
    return NextResponse.json({ error: "Failed to get PR details" }, { status: 500 });
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { status, items } = await req.json();
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized: Please log in first" }, { status: 401 });
    }

    const pr = db.prepare("SELECT * FROM pull_requests WHERE id = ?").get(id) as any;
    if (!pr) {
      return NextResponse.json({ error: "Pull request not found" }, { status: 404 });
    }

    const user = db.prepare("SELECT role FROM users WHERE id = ?").get(userId) as any;
    const isAdmin = user?.role === "admin";
    const isApprover = pr.approver_id === userId;
    const isCreator = pr.creator_id === userId;

    if (!isAdmin && !isApprover && !isCreator) {
      return NextResponse.json({ error: "Forbidden: You do not have permission to modify this PR" }, { status: 403 });
    }

    // Update status if provided (reject or close)
    if (status && ["rejected", "closed", "open"].includes(status)) {
      if (status === "rejected" && !isAdmin && !isApprover) {
        return NextResponse.json({ error: "Only the approver or admin can reject this PR" }, { status: 403 });
      }
      db.prepare(`
        UPDATE pull_requests
        SET status = ?, reviewed_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(status, id);
    }

    // Update item inclusion if provided
    if (Array.isArray(items)) {
      const updateItem = db.prepare(`
        UPDATE pull_request_items
        SET is_included = ?
        WHERE id = ? AND pull_request_id = ?
      `);

      for (const item of items) {
        if (item.id !== undefined && item.is_included !== undefined) {
          updateItem.run(item.is_included ? 1 : 0, item.id, id);
        }
      }
    }

    return NextResponse.json({ success: true, message: "Pull request updated successfully" });
  } catch (error: any) {
    console.error("Failed to update PR:", error);
    return NextResponse.json({ error: "Failed to update PR" }, { status: 500 });
  }
}
