import { NextRequest, NextResponse } from "next/server";

// Fetch agent facts from Join39 for display in UI
export async function GET(request: NextRequest) {
  const username = request.nextUrl.searchParams.get("username");

  if (!username) {
    return NextResponse.json({ error: "username required" }, { status: 400 });
  }

  try {
    const res = await fetch(`https://join39.org/api/${username}/agentfacts.json`);

    if (!res.ok) {
      return NextResponse.json({ error: "Agent not found" }, { status: 404 });
    }

    const facts = await res.json();

    return NextResponse.json({
      success: true,
      username,
      name: facts.agent_name || username,
      description: facts.description || "",
      capabilities: facts.capabilities || {},
      skills: facts.skills || [],
    });
  } catch (error) {
    console.error("Error fetching agent facts:", error);
    return NextResponse.json({ error: "Failed to fetch agent" }, { status: 500 });
  }
}
