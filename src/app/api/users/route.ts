import db from "@/lib/db";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const users = db.prepare("SELECT id, name, username, role FROM users").all();
    return NextResponse.json(users);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch users" }, { status: 500 });
  }
}
