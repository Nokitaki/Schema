import db from "@/lib/db";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import crypto from "crypto";

export async function POST(req: Request) {
  try {
    const { sourceSchemaId } = await req.json();
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sourceSchema = db.prepare("SELECT * FROM schemas WHERE id = ?").get(sourceSchemaId) as any;
    if (!sourceSchema) {
      return NextResponse.json({ error: "Source schema not found" }, { status: 404 });
    }

    const newSchemaId = `schema-${crypto.randomUUID()}`;
    const newName = `${sourceSchema.name} (Fork)`;
    
    const insert = db.prepare(`
      INSERT INTO schemas (id, name, description, source_dbml, visibility, is_source_of_truth, forked_from_id, owner_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insert.run(
      newSchemaId,
      newName,
      `Fork of ${sourceSchema.name}`,
      sourceSchema.source_dbml,
      'private',
      0, // not source of truth
      sourceSchema.id,
      userId
    );

    const newSchema = db.prepare("SELECT * FROM schemas WHERE id = ?").get(newSchemaId);
    return NextResponse.json(newSchema);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fork schema" }, { status: 500 });
  }
}
