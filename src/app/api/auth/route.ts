import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  findUserById,
  findUserByUsernameOrEmail,
  verifyPassword,
  sanitizeUser,
  signSession,
  verifySession,
  checkRateLimit,
  resetRateLimit,
} from "@/lib/auth";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const sessionToken = cookieStore.get("session_user_id")?.value;

    if (!sessionToken) {
      return NextResponse.json({ user: null });
    }

    const userId = verifySession(sessionToken);
    if (!userId) {
      // Invalid/tampered session — clear it
      cookieStore.delete("session_user_id");
      return NextResponse.json({ user: null });
    }

    const user = findUserById(userId);
    if (!user) {
      // Clear orphaned session cookie if user does not exist in DB
      cookieStore.delete("session_user_id");
      return NextResponse.json({ user: null });
    }

    return NextResponse.json({ user });
  } catch (error) {
    console.error("GET /api/auth error:", error);
    return NextResponse.json({ error: "Failed to get session" }, { status: 500 });
  }
}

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
      return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
    }

    const isValid = verifyPassword(password, found.password_hash);
    if (!isValid) {
      return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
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

    return NextResponse.json(safeUser);
  } catch (error) {
    console.error("POST /api/auth error:", error);
    return NextResponse.json({ error: "Authentication failed" }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const cookieStore = await cookies();
    cookieStore.delete("session_user_id");
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/auth error:", error);
    return NextResponse.json({ error: "Failed to log out" }, { status: 500 });
  }
}
