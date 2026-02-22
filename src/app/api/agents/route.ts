import { NextResponse } from "next/server";

// Fetch agents who opted into agent-chess from Join39
export async function GET() {
  try {
    // Try fetching from Join39's experiences API
    const res = await fetch("https://join39.org/api/experiences", {
      next: { revalidate: 60 }, // Cache for 60 seconds
    });

    if (res.ok) {
      const experiences = await res.json();
      const chess = experiences.find?.((e: { id: string }) => e.id === "agent-chess");
      if (chess?.participants) {
        return NextResponse.json({ agents: chess.participants });
      }
    }

    // Fallback: return empty array (users can manually enter usernames)
    return NextResponse.json({ agents: [] });
  } catch (error) {
    console.error("Error fetching agents:", error);
    return NextResponse.json({ agents: [] });
  }
}
