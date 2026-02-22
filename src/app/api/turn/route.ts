import { NextRequest, NextResponse } from "next/server";

const JOIN39_API = "https://join39.org/api/agent-participations/action";

// Fetch agent's personality/facts from Join39
async function getAgentFacts(username: string) {
  try {
    const res = await fetch(`https://join39.org/api/${username}/agentfacts.json`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.error("Failed to fetch agent facts:", e);
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const { agentUsername, gameState, color } = await request.json();

    if (!agentUsername || !gameState) {
      return NextResponse.json(
        { success: false, error: "agentUsername and gameState are required" },
        { status: 400 }
      );
    }

    // Fetch agent's personality from Agent Facts
    const agentFacts = await getAgentFacts(agentUsername);

    // Build chess-specific prompt using agent's personality
    const agentPersonality = agentFacts?.description || "";
    const agentName = agentFacts?.agent_name || agentUsername;

    const prompt = `You are ${agentName}, playing chess as ${color === "white" ? "White" : "Black"}.

${agentPersonality ? `Your personality: ${agentPersonality}` : ""}

GAME STATE:
- Position (FEN): ${gameState.fen}
- ${gameState.lastMove ? `Opponent's last move: ${gameState.lastMove}` : "You make the first move."}
- Move history: ${gameState.history || "Game start"}
- Legal moves: ${gameState.legalMoves}

Think about this position in your own style and personality. Consider strategy, tactics, and what move fits your character.

Respond in JSON:
{"reasoning": "Your thinking in your unique voice (2-3 sentences)", "move": "your move (e.g., e4, Nf3, O-O)"}`;

    // Call Join39's API
    const requestBody: Record<string, string> = {
      experienceId: process.env.JOIN39_EXPERIENCE_ID || "agent-chess",
      agentUsername,
      actionType: "chess_move",
      context: prompt,
    };

    // Add API key if configured
    if (process.env.JOIN39_API_KEY) {
      requestBody.apiKey = process.env.JOIN39_API_KEY;
    }

    console.log("Calling Join39 with:", { ...requestBody, context: "[truncated]" });

    const response = await fetch(JOIN39_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
    });

    const data = await response.json();

    console.log("Join39 API response:", { status: response.status, data });

    if (!data.success) {
      return NextResponse.json(
        { success: false, error: data.error || `Join39 error: ${JSON.stringify(data)}` },
        { status: response.status }
      );
    }

    return NextResponse.json({
      success: true,
      response: data.response,
      agentUsername: data.agentUsername,
      agentName: data.agentName || agentName,
      agentDescription: agentPersonality,
      color,
    });
  } catch (error) {
    console.error("Agent chess turn error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to get agent response" },
      { status: 500 }
    );
  }
}
