import db from "@/lib/db";
import { NextResponse } from "next/server";
import { computeSchemaDiff } from "@/lib/diff";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const resolvedParams = await params;
    const schemaId = resolvedParams.id;

    const fork = db.prepare("SELECT * FROM schemas WHERE id = ?").get(schemaId) as any;
    if (!fork) {
      return NextResponse.json({ error: "Schema not found" }, { status: 404 });
    }

    if (!fork.forked_from_id) {
      return NextResponse.json({
        isFork: false,
        diffs: []
      });
    }

    const canonical = db.prepare("SELECT * FROM schemas WHERE id = ?").get(fork.forked_from_id) as any;
    if (!canonical) {
      return NextResponse.json({ error: "Canonical schema not found" }, { status: 404 });
    }

    const canonicalRemarksRows = db.prepare("SELECT table_name, field_name, remark FROM schema_remarks WHERE schema_id = ?").all(fork.forked_from_id) as any[];
    const forkRemarksRows = db.prepare("SELECT table_name, field_name, remark FROM schema_remarks WHERE schema_id = ?").all(fork.id) as any[];

    const canonicalRemarks: Record<string, string> = {};
    canonicalRemarksRows.forEach((r) => {
      const key = r.field_name ? `${r.table_name}.${r.field_name}` : r.table_name;
      canonicalRemarks[key] = r.remark;
    });

    const forkRemarks: Record<string, string> = {};
    forkRemarksRows.forEach((r) => {
      const key = r.field_name ? `${r.table_name}.${r.field_name}` : r.table_name;
      forkRemarks[key] = r.remark;
    });

    const diffs = computeSchemaDiff(
      canonical.source_dbml,
      fork.source_dbml,
      canonicalRemarks,
      forkRemarks
    );

    return NextResponse.json({
      isFork: true,
      canonicalSchema: {
        id: canonical.id,
        name: canonical.name,
      },
      forkSchema: {
        id: fork.id,
        name: fork.name,
      },
      diffs,
    });
  } catch (error: any) {
    console.error("Diff API error:", error);
    return NextResponse.json({ error: "Failed to compute diff" }, { status: 500 });
  }
}
