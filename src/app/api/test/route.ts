import { NextRequest, NextResponse } from "next/server";

// Test endpoint to debug Join39 API connection
export async function GET(request: NextRequest) {
  const username = request.nextUrl.searchParams.get("username") || "riskypac028";
  const experienceId = request.nextUrl.searchParams.get("experienceId") || "agent-chess";

  try {
    // Test 1: Can we fetch agent facts?
    const factsRes = await fetch(`https://join39.org/api/${username}/agentfacts.json`);
    const factsData = factsRes.ok ? await factsRes.json() : { error: factsRes.status };

    // Test 2: Try the action API
    const actionRes = await fetch("https://join39.org/api/agent-participations/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        experienceId,
        agentUsername: username,
        actionType: "chess_move",
        context: "Test ping - respond with OK",
      }),
    });

    const actionData = await actionRes.json();

    return NextResponse.json({
      agentFacts: { status: factsRes.status, data: factsData },
      actionApi: { status: actionRes.status, data: actionData },
      testedWith: { username, experienceId },
    });
  } catch (error) {
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}
