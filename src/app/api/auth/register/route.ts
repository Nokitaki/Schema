import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  findUserByUsernameOrEmail,
  createLocalUser,
  signSession,
} from "@/lib/auth";

// Registration is temporarily disabled
export async function POST(_req: Request) {
  return NextResponse.json(
    { error: "Account registration is temporarily disabled. Please contact an administrator to obtain an account." },
    { status: 403 }
  );
}

