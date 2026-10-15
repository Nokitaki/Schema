import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  findUserByUsernameOrEmail,
  verifyPassword,
  sanitizeUser,
  signSession,
  checkRateLimit,
  resetRateLimit,
} from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { username, password } = body;

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username and password are required" },
        { status: 400 }
      );
    }

    // Rate limit check (enforced in production to guard against brute-force)
    if (process.env.NODE_ENV === "production") {
      const rateCheck = checkRateLimit(username.trim().toLowerCase());
      if (!rateCheck.allowed) {
        return NextResponse.json(
          { error: `Too many login attempts. Try again in ${rateCheck.retryAfterSeconds} seconds.` },
          { status: 429 }
        );
      }
    }

    const found = findUserByUsernameOrEmail(username);
    if (!found) {
      return NextResponse.json(
        { error: "Invalid username or password" },
        { status: 401 }
      );
    }

    const valid = verifyPassword(password, found.password_hash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid username or password" },
        { status: 401 }
      );
    }

    // Successful login — reset rate limit
    resetRateLimit(username.trim().toLowerCase());
    const safeUser = sanitizeUser(found);

    const cookieStore = await cookies();
    cookieStore.set("session_user_id", signSession(safeUser.id), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
      sameSite: "lax",
    });

    return NextResponse.json({ user: safeUser });
  } catch (error) {
    console.error("POST /api/auth/login error:", error);
    return NextResponse.json({ error: "Failed to sign in" }, { status: 500 });
  }
}
