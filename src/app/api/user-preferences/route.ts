import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getUserPreferences, upsertUserPreferences } from "@/lib/db";
import { verifySession } from "@/lib/auth";

async function getActiveUserId(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const sessionToken = cookieStore.get("session_user_id")?.value;
    if (sessionToken) return verifySession(sessionToken);
  } catch {}

  return null;
}

export async function GET(req: Request) {
  try {
    const userId = await getActiveUserId();
    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const prefs = getUserPreferences(userId);
    return NextResponse.json(prefs);
  } catch (error: any) {
    console.error("GET /api/user-preferences error:", error);
    return NextResponse.json({ error: "Failed to fetch user preferences" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const userId = await getActiveUserId();
    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json();

    const updated = upsertUserPreferences(userId, {
      settings: body.settings,
      table_colors: body.table_colors,
      layout_positions: body.layout_positions,
    });

    return NextResponse.json(updated);
  } catch (error: any) {
    console.error("PATCH /api/user-preferences error:", error);
    return NextResponse.json({ error: "Failed to update user preferences" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const userId = await getActiveUserId();
    if (!userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const url = new URL(req.url);
    const resetType = url.searchParams.get("type"); // "colors" | "settings" | "layout" | "all"

    let dataToUpdate: any = {};
    if (resetType === "colors") {
      dataToUpdate = { table_colors: {} };
    } else if (resetType === "layout") {
      dataToUpdate = { layout_positions: {} };
    } else {
      // Default reset all
      dataToUpdate = {
        settings: {},
        table_colors: {},
        layout_positions: {},
      };
    }

    const reset = upsertUserPreferences(userId, dataToUpdate);
    return NextResponse.json(reset);
  } catch (error: any) {
    console.error("DELETE /api/user-preferences error:", error);
    return NextResponse.json({ error: "Failed to reset user preferences" }, { status: 500 });
  }
}
