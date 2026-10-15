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

    const user = db.prepare("SELECT id, name, username FROM users WHERE id = ?").get(userId) as any;
    const displayName = user?.name?.trim() || user?.username?.trim() || "User";

    // Enforce that a user can only fork once per canonical schema
    const canonicalId = sourceSchema.is_source_of_truth === 1 ? sourceSchema.id : sourceSchema.forked_from_id;
    if (canonicalId) {
      const existingFork = db.prepare(
        "SELECT id, name FROM schemas WHERE forked_from_id = ? AND owner_id = ?"
      ).get(canonicalId, userId) as any;

      if (existingFork) {
        return NextResponse.json(
          { error: `You already have a fork of this schema: "${existingFork.name}". You can only fork once.` },
          { status: 400 }
        );
      }
    }

    const newSchemaId = `schema-${crypto.randomUUID()}`;
    const newName = `${sourceSchema.name} (${displayName})`;
    
    const insert = db.prepare(`
      INSERT INTO schemas (id, name, description, source_dbml, visibility, is_source_of_truth, forked_from_id, owner_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insert.run(
      newSchemaId,
      newName,
      `Fork of ${sourceSchema.name} by ${displayName}`,
      sourceSchema.source_dbml,
      'private',
      0, // not source of truth
      canonicalId || sourceSchema.id,
      userId
    );

    const newSchema = db.prepare("SELECT * FROM schemas WHERE id = ?").get(newSchemaId);
    return NextResponse.json(newSchema);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fork schema" }, { status: 500 });
  }
}
