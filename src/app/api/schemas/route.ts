import db from "@/lib/db";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import { SAMPLE_SOURCE, STARTER_SOURCE, BLANK_SOURCE } from "@/lib/sample";
import crypto from "crypto";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Authentication required to access schemas" }, { status: 401 });
    }

    // Fetch all public schemas and private schemas owned by the authenticated user
    const query = "SELECT id, name, description, visibility, is_source_of_truth, forked_from_id, owner_id, created_at, updated_at FROM schemas WHERE visibility = 'public' OR owner_id = ? ORDER BY is_source_of_truth DESC, created_at DESC";
    const schemas = db.prepare(query).all(userId);
    return NextResponse.json(schemas);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch schemas" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Authentication required to create a schema" }, { status: 401 });
    }

    const body = await req.json();
    const rawName = typeof body.name === "string" ? body.name.trim() : "";
    if (!rawName) {
      return NextResponse.json({ error: "Schema name is required" }, { status: 400 });
    }
    if (rawName.length > 120) {
      return NextResponse.json({ error: "Schema name must be 120 characters or fewer" }, { status: 400 });
    }

    const description =
      typeof body.description === "string" && body.description.trim()
        ? body.description.trim()
        : "Personal local schema (not shared)";

    const template = typeof body.template === "string" ? body.template : "starter";
    let sourceDbml = STARTER_SOURCE;

    if (typeof body.source_dbml === "string" && body.source_dbml.trim() !== "undefined") {
      if (Buffer.byteLength(body.source_dbml, "utf8") > 2 * 1024 * 1024) {
        return NextResponse.json({ error: "DBML source exceeds 2 MB limit" }, { status: 413 });
      }
      sourceDbml = body.source_dbml;
    } else if (template === "blank") {
      sourceDbml = BLANK_SOURCE;
    } else if (template === "sample") {
      sourceDbml = SAMPLE_SOURCE;
    }

    const newSchemaId = `schema-local-${crypto.randomUUID()}`;

    db.prepare(`
      INSERT INTO schemas (
        id, name, description, source_dbml, visibility, is_source_of_truth, forked_from_id, owner_id
      ) VALUES (?, ?, ?, ?, 'private', 0, NULL, ?)
    `).run(newSchemaId, rawName, description, sourceDbml, userId);

    // Seed baseline v1.0 snapshot so version history works immediately
    const baselineId = `v-${newSchemaId}-1`;
    db.prepare(`
      INSERT INTO schema_versions (
        id, schema_id, version_number, name, description,
        source_dbml, layout_positions, pinned_tables, created_by, is_manual
      ) VALUES (?, ?, 1, 'v1.0 Baseline', 'Initial local schema baseline', ?, '{}', '{}', ?, 1)
    `).run(baselineId, newSchemaId, sourceDbml, userId);

    const created = db.prepare("SELECT * FROM schemas WHERE id = ?").get(newSchemaId);
    return NextResponse.json(created, { status: 201 });
  } catch (error: any) {
    console.error("Failed to create local schema:", error);
    return NextResponse.json({ error: error?.message || "Failed to create local schema" }, { status: 500 });
  }
}

