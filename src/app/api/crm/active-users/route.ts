import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const authorization = request.headers.get("Authorization");
  if (!authorization) {
    return NextResponse.json({ message: "Sessão necessária." }, { status: 401 });
  }

  const headers = new Headers({ Authorization: authorization });
  const instance = request.headers.get("X-CRM-Instance");
  if (instance) headers.set("X-CRM-Instance", instance);

  try {
    const upstream = await fetch("http://127.0.0.1:8005/api/whatsapp/reports/active-users", {
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ message: "Não foi possível consultar o relatório." }, { status: 502 });
  }
}
