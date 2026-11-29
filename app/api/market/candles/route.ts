
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_SYMBOLS = /^[A-Z]{6}$/;
const REQUEST_TIMEOUT_MS = 10_000;

const ALLOWED_INTERVALS = [
  "1min",
  "5min",
  "15min",
  "30min",
  "1h",
  "2h",
  "4h",
  "1day",
  "1week",
] as const;

type CandleInterval = (typeof ALLOWED_INTERVALS)[number];

export async function GET(request: Request) {
  const apiKey = process.env.TWELVE_DATA_API_KEY;

  if (!apiKey) {
    console.error("[Market Candles] TWELVE_DATA_API_KEY is missing.");

    return NextResponse.json(
      { error: "Market data API key is not configured." },
      { status: 500 }
    );
  }

  const { searchParams } = new URL(request.url);

  const rawSymbol = (
    searchParams.get("symbol") ?? "EUR/USD"
  )
    .trim()
    .toUpperCase();

  const symbol = rawSymbol.replace("/", "");

  if (!ALLOWED_SYMBOLS.test(symbol)) {
    return NextResponse.json(
      {
        error: "Use a valid forex pair, such as EUR/USD or GBP/JPY.",
      },
      { status: 400 }
    );
  }

  const interval = (
    searchParams.get("interval") ?? "1h"
  ) as CandleInterval;

  if (!ALLOWED_INTERVALS.includes(interval)) {
    return NextResponse.json(
      {
        error:
          "Invalid interval. Use 1min, 5min, 15min, 30min, 1h, 2h, 4h, 1day, or 1week.",
      },
      { status: 400 }
    );
  }

  const outputsizeRaw = Number(
    searchParams.get("outputsize") ?? "300"
  );

  if (
    !Number.isInteger(outputsizeRaw) ||
    outputsizeRaw < 1 ||
    outputsizeRaw > 5000
  ) {
    return NextResponse.json(
      {
        error: "Output size must be an integer between 1 and 5000.",
      },
      { status: 400 }
    );
  }

  const normalizedSymbol = `${symbol.slice(0, 3)}/${symbol.slice(3)}`;

  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  );

  try {
    const url = new URL(
      "https://api.twelvedata.com/time_series"
    );

    url.searchParams.set("symbol", normalizedSymbol);
    url.searchParams.set("interval", interval);
    url.searchParams.set("outputsize", String(outputsizeRaw));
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
        `[Market Candles] Twelve Data returned invalid JSON. HTTP ${response.status}.`
      );

      return NextResponse.json(
        { error: "Market data provider returned an invalid response." },
        { status: 502 }
      );
    }

    if (!response.ok) {
      console.error("[Market Candles] Provider HTTP error:", {
        status: response.status,
        message: data?.message ?? data?.error ?? "Unknown provider error",
        code: data?.code,
      });

      return NextResponse.json(
        { error: "Market data provider request failed." },
        { status: 502 }
      );
    }

    if (
      data?.status === "error" ||
      (data?.code && data?.message)
    ) {
      console.error("[Market Candles] Provider API error:", {
        message: data?.message ?? "Unknown provider error",
        code: data?.code,
      });

      return NextResponse.json(
        {
          error:
            data?.message ?? "Market data provider returned an error.",
        },
        { status: 502 }
      );
    }

    if (!Array.isArray(data?.values)) {
      console.error(
        "[Market Candles] Provider response did not contain candle data."
      );

      return NextResponse.json(
        { error: "No candlestick data was returned." },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        meta: data.meta,
        values: data.values,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      console.error("[Market Candles] Provider request timed out.");

      return NextResponse.json(
        { error: "Market data request timed out. Please try again." },
        { status: 504 }
      );
    }

    console.error(
      "[Market Candles] Request failed:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return NextResponse.json(
      { error: "Unable to retrieve candlestick data." },
      { status: 502 }
    );
  } finally {
    clearTimeout(timeout);
  }
}
