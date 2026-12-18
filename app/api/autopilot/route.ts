import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

export const runtime = "nodejs";

async function isAdmin() {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Cookie updates are not needed for this read-only auth check.
          }
        },
      },
    }
  );

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return false;

  const { data: admin, error: adminError } = await supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", data.user.id)
    .maybeSingle();

  return !adminError && Boolean(admin);
}

export async function POST(request: Request) {
  try {
    if (!(await isAdmin())) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const gasUrl = process.env.GAS_WEB_APP_URL;
    const token = process.env.GAS_API_TOKEN;
    if (!gasUrl || !token) {
      return NextResponse.json(
        { ok: false, error: "Autopilot backend belum dikonfigurasi di server." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const allowedActions = ["createDraft", "getReviewQueue", "reviewDraft", "health"];
    if (!allowedActions.includes(body.action)) {
      return NextResponse.json({ ok: false, error: "Aksi tidak diizinkan." }, { status: 400 });
    }

    const upstream = await fetch(gasUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        token,
        action: body.action,
        data: body.data ?? {},
      }),
      cache: "no-store",
      redirect: "follow",
    });

    const result = await upstream.json();
    return NextResponse.json(result, { status: upstream.ok ? 200 : 502 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Terjadi kesalahan.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
