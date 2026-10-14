import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySession } from "@/lib/auth";
import { syncCatalogToMarkdownFiles } from "@/lib/db";

export async function POST() {
  try {
    const cookieStore = await cookies();
    const userId = verifySession(cookieStore.get("session_user_id")?.value || "");

    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const result = syncCatalogToMarkdownFiles();
    return NextResponse.json({
      success: true,
      message: `Synchronized ${result.synced} recipes to catalog/ directory for Microsoft Copilot`,
      files: result.files,
    });
  } catch (error) {
    console.error("POST /api/catalog/sync error:", error);
    return NextResponse.json({ error: "Failed to sync catalog files" }, { status: 500 });
  }
}
