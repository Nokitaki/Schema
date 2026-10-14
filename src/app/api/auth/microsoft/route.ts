import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getMicrosoftAuthConfig, findUserByUsernameOrEmail, sanitizeUser, signSession } from "@/lib/auth";
import db from "@/lib/db";
import crypto from "crypto";

export async function GET() {
  const config = getMicrosoftAuthConfig();

  if (config.isConfigured) {
    const scope = encodeURIComponent("openid profile email User.Read");
    const redirectUrl = `https://login.microsoftonline.com/${config.tenantId}/oauth2/v2.0/authorize?client_id=${config.clientId}&response_type=code&redirect_uri=${encodeURIComponent(config.redirectUri)}&response_mode=query&scope=${scope}&state=schema_oauth_state`;
    return NextResponse.json({
      configured: true,
      authUrl: redirectUrl,
    });
  }

  return NextResponse.json({
    configured: false,
    message: "Microsoft Entra ID is ready for credentials. Configure AZURE_AD_CLIENT_ID and AZURE_AD_CLIENT_SECRET in your environment variables.",
    simulatedAvailable: process.env.NODE_ENV === "development",
  });
}

// Development-only simulation of Microsoft SSO login
export async function POST(req: Request) {
  // Block simulated SSO in production
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "Microsoft SSO simulation is not available in production. Configure real OAuth credentials." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const email = (body.email || "developer@microsoft.enterprise").trim().toLowerCase();
    const name = body.name || "Microsoft User";
    const username = email.split("@")[0].replace(/[^a-zA-Z0-9_]/g, "_");

    let existing = findUserByUsernameOrEmail(email) || findUserByUsernameOrEmail(username);
    let userToLogin: any;

    if (!existing) {
      const id = `user-ms-${crypto.randomUUID().slice(0, 8)}`;
      db.prepare(`
        INSERT INTO users (id, name, username, email, password_hash, role, auth_provider)
        VALUES (?, ?, ?, ?, ?, 'member', 'microsoft')
      `).run(id, name, username, email, "sso_managed");

      userToLogin = {
        id,
        name,
        username,
        email,
        role: "member",
        auth_provider: "microsoft",
      };
    } else {
      userToLogin = sanitizeUser(existing);
    }

    const cookieStore = await cookies();
    cookieStore.set("session_user_id", signSession(userToLogin.id), {
      httpOnly: true,
      secure: false, // development simulation only
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
      sameSite: "lax",
    });

    return NextResponse.json({
      user: userToLogin,
      message: "Signed in via Microsoft SSO (development simulation).",
    });
  } catch (error) {
    console.error("POST /api/auth/microsoft error:", error);
    return NextResponse.json({ error: "Microsoft authentication failed" }, { status: 500 });
  }
}
