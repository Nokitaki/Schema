import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  findUserByUsernameOrEmail,
  createLocalUser,
  signSession,
} from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { name, username, email, password } = body;

    if (!name || !username || !password) {
      return NextResponse.json(
        { error: "Name, username, and password are required" },
        { status: 400 }
      );
    }

    if (username.length < 3) {
      return NextResponse.json(
        { error: "Username must be at least 3 characters" },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters" },
        { status: 400 }
      );
    }

    const existing = findUserByUsernameOrEmail(username);
    if (existing) {
      return NextResponse.json(
        { error: "Username is already taken" },
        { status: 409 }
      );
    }

    if (email) {
      const existingEmail = findUserByUsernameOrEmail(email);
      if (existingEmail) {
        return NextResponse.json(
          { error: "Email is already in use" },
          { status: 409 }
        );
      }
    }

    const newUser = createLocalUser({
      name,
      username,
      email,
      password,
      role: "member",
    });

    const cookieStore = await cookies();
    cookieStore.set("session_user_id", signSession(newUser.id), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
      sameSite: "lax",
    });

    return NextResponse.json({ user: newUser });
  } catch (error) {
    console.error("POST /api/auth/register error:", error);
    return NextResponse.json({ error: "Failed to create account" }, { status: 500 });
  }
}
