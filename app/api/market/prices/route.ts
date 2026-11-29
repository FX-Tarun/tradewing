import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_SYMBOLS = /^[A-Z]{6}$/;
const REQUEST_TIMEOUT_MS = 10_000;

export async function GET(request: Request) {
  const apiKey = process.env.TWELVE_DATA_API_KEY;

  if (!apiKey) {
    console.error("[Market Prices] TWELVE_DATA_API_KEY is missing.");

    return NextResponse.json(
      { error: "Market data API key is not configured." },
      { status: 500 }
    );
  }

  const { searchParams } = new URL(request.url);
  const requestedSymbols = searchParams.get("symbols") ?? "EUR/USD";

  const symbols = [
    ...new Set(
      requestedSymbols
        .split(",")
        .map((symbol) => symbol.trim().toUpperCase())
    ),
  ];

  if (
    symbols.length < 1 ||
    symbols.length > 5 ||
    symbols.some(
      (symbol) => !ALLOWED_SYMBOLS.test(symbol.replace("/", ""))
    )
  ) {
    return NextResponse.json(
      {
        error: "Use 1–5 valid forex pairs, such as EUR/USD,GBP/JPY.",
      },
      { status: 400 }
    );
  }

  const normalizedSymbols = symbols.map((symbol) => {
    const clean = symbol.replace("/", "");
    return `${clean.slice(0, 3)}/${clean.slice(3)}`;
  });

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  );

  try {
    const url = new URL("https://api.twelvedata.com/price");
    url.searchParams.set("symbol", normalizedSymbols.join(","));
    url.searchParams.set("apikey", apiKey);

    const response = await fetch(url.toString(), {
      cache: "no-store",
      signal: controller.signal,
    });

    const responseText = await response.text();

    let data: any;

    try {
      data = JSON.parse(responseText);
    } catch {
      console.error(
        `[Market Prices] Twelve Data returned non-JSON content. HTTP ${response.status}.`
      );

      return NextResponse.json(
        { error: "Market data provider returned an invalid response." },
        { status: 502 }
      );
    }

    if (!response.ok) {
      // Avoid logging the request URL because it contains the API key.
      console.error("[Market Prices] Provider HTTP error:", {
        status: response.status,
        message: data?.message ?? data?.error ?? "Unknown provider error",
        code: data?.code,
      });

      return NextResponse.json(
        { error: "Market data provider request failed." },
        { status: 502 }
      );
    }

    if (data?.status === "error" || data?.code && data?.message) {
      console.error("[Market Prices] Provider API error:", {
        message: data?.message ?? "Unknown provider error",
        code: data?.code,
      });

      return NextResponse.json(
        { error: "Market data provider returned an error." },
        { status: 502 }
      );
    }

    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      console.error("[Market Prices] Provider request timed out.");

      return NextResponse.json(
        { error: "Market data request timed out. Please try again." },
        { status: 504 }
      );
    }

    console.error(
      "[Market Prices] Request failed:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return NextResponse.json(
      { error: "Unable to retrieve market prices." },
      { status: 502 }
    );
  } finally {
    clearTimeout(timeout);
  }
}
