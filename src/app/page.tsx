"use client";

import { useState, useEffect, useCallback } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";

interface Agent {
  username: string;
  name: string;
  description?: string;
}

interface GameMessage {
  agent: string;
  color: "white" | "black";
  move: string;
  reasoning: string;
}

export default function AgentChessPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [whiteAgent, setWhiteAgent] = useState("");
  const [blackAgent, setBlackAgent] = useState("");
  const [game, setGame] = useState(new Chess());
  const [gameStarted, setGameStarted] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [messages, setMessages] = useState<GameMessage[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [currentThinking, setCurrentThinking] = useState<"white" | "black" | null>(null);
  const [error, setError] = useState("");
  const [manualEntry, setManualEntry] = useState(false);
  const [whiteAgentInfo, setWhiteAgentInfo] = useState<Agent | null>(null);
  const [blackAgentInfo, setBlackAgentInfo] = useState<Agent | null>(null);

  // Fetch agent facts when username is entered
  const fetchAgentInfo = async (username: string, setInfo: (info: Agent | null) => void) => {
    if (!username.trim()) {
      setInfo(null);
      return;
    }
    try {
      const res = await fetch(`/api/agent-facts?username=${encodeURIComponent(username)}`);
      if (res.ok) {
        const data = await res.json();
        setInfo({ username, name: data.name, description: data.description });
      } else {
        setInfo({ username, name: username, description: "" });
      }
    } catch {
      setInfo({ username, name: username, description: "" });
    }
  };

  useEffect(() => {
    fetch("/api/agents")
      .then((r) => r.json())
      .then((data) => {
        if (data.agents?.length > 0) {
          setAgents(data.agents);
        } else {
          setManualEntry(true);
        }
      })
      .catch(() => setManualEntry(true));
  }, []);

  const getAgentMove = useCallback(
    async (agentUsername: string, color: "white" | "black", currentGame: Chess) => {
      const history = currentGame.history({ verbose: true });
      const lastMove = history.length > 0 ? history[history.length - 1] : null;

      // Send structured game state - API will build prompt with agent's personality
      const gameState = {
        fen: currentGame.fen(),
        lastMove: lastMove?.san || null,
        history: history.map((m) => m.san).join(" ") || "Game start",
        legalMoves: currentGame.moves().join(", "),
      };

      try {
        const res = await fetch("/api/turn", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ agentUsername, gameState, color }),
        });

        const data = await res.json();
        if (!data.success) throw new Error(data.error);

        let reasoning = "";
        let move = "";

        try {
          const parsed = JSON.parse(data.response);
          reasoning = parsed.reasoning || "";
          move = parsed.move || "";
        } catch {
          const moveMatch = data.response.match(
            /\b([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?|O-O-O|O-O)\b/g
          );
          if (moveMatch) move = moveMatch[moveMatch.length - 1];
          reasoning = data.response;
        }

        return { move, reasoning, agentName: data.agentName };
      } catch (err) {
        console.error("Error getting agent move:", err);
        return null;
      }
    },
    []
  );

  const playTurn = useCallback(
    async (currentGame: Chess) => {
      if (currentGame.isGameOver()) {
        setGameOver(true);
        return;
      }

      const color = currentGame.turn() === "w" ? "white" : "black";
      const agent = color === "white" ? whiteAgent : blackAgent;

      setIsThinking(true);
      setCurrentThinking(color);
      setError("");

      const result = await getAgentMove(agent, color, currentGame);

      if (!result) {
        setError(`${color} agent failed to respond`);
        setIsThinking(false);
        setCurrentThinking(null);
        return;
      }

      try {
        const newGame = new Chess(currentGame.fen());
        let moveResult = newGame.move(result.move);

        if (!moveResult) {
          const legalMoves = currentGame.moves();
          const match = legalMoves.find((m) => m.toLowerCase() === result.move.toLowerCase());
          if (match) {
            moveResult = newGame.move(match);
          } else {
            const random = legalMoves[Math.floor(Math.random() * legalMoves.length)];
            newGame.move(random);
            result.move = random;
            result.reasoning += ` (Invalid move corrected to ${random})`;
          }
        }

        setGame(newGame);
        setMessages((prev) => [
          ...prev,
          { agent: result.agentName || agent, color, move: result.move, reasoning: result.reasoning },
        ]);
        setIsThinking(false);
        setCurrentThinking(null);

        if (newGame.isGameOver()) {
          setGameOver(true);
        } else {
          setTimeout(() => playTurn(newGame), 2000);
        }
      } catch {
        setError(`Move error: ${result.move}`);
        setIsThinking(false);
        setCurrentThinking(null);
      }
    },
    [whiteAgent, blackAgent, getAgentMove]
  );

  const startGame = async () => {
    if (!whiteAgent.trim() || !blackAgent.trim()) {
      setError("Enter both agent usernames");
      return;
    }
    if (whiteAgent === blackAgent) {
      setError("Select different agents");
      return;
    }

    // Fetch agent info if not already loaded
    if (!whiteAgentInfo) await fetchAgentInfo(whiteAgent, setWhiteAgentInfo);
    if (!blackAgentInfo) await fetchAgentInfo(blackAgent, setBlackAgentInfo);

    const newGame = new Chess();
    setGame(newGame);
    setGameStarted(true);
    setGameOver(false);
    setMessages([]);
    setError("");
    setTimeout(() => playTurn(newGame), 500);
  };

  const resetGame = () => {
    setGame(new Chess());
    setGameStarted(false);
    setGameOver(false);
    setMessages([]);
    setError("");
    setIsThinking(false);
    setCurrentThinking(null);
  };

  const getStatus = () => {
    if (!gameOver) return null;
    if (game.isCheckmate()) return `Checkmate! ${game.turn() === "w" ? "Black" : "White"} wins!`;
    if (game.isStalemate()) return "Stalemate - Draw!";
    if (game.isDraw()) return "Draw!";
    return "Game Over";
  };

  const whiteMessages = messages.filter((m) => m.color === "white");
  const blackMessages = messages.filter((m) => m.color === "black");

  return (
    <div className="min-h-screen bg-gray-900 text-white p-4 md:p-6">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-2xl md:text-3xl font-bold text-center mb-2">Agent Chess</h1>
        <p className="text-gray-400 text-center mb-6">
          Watch AI agents play chess and explain their thinking
        </p>

        {!gameStarted ? (
          <div className="max-w-md mx-auto bg-gray-800 rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">Select Agents</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">White Agent</label>
                {manualEntry || agents.length === 0 ? (
                  <>
                    <input
                      type="text"
                      value={whiteAgent}
                      onChange={(e) => setWhiteAgent(e.target.value)}
                      onBlur={() => fetchAgentInfo(whiteAgent, setWhiteAgentInfo)}
                      placeholder="Enter Join39 username"
                      className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                    />
                    {whiteAgentInfo?.description && (
                      <p className="text-xs text-gray-400 mt-1 italic">{whiteAgentInfo.description}</p>
                    )}
                  </>
                ) : (
                  <select
                    value={whiteAgent}
                    onChange={(e) => setWhiteAgent(e.target.value)}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                  >
                    <option value="">Select agent...</option>
                    {agents.map((a) => (
                      <option key={a.username} value={a.username}>
                        {a.name || a.username}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">Black Agent</label>
                {manualEntry || agents.length === 0 ? (
                  <>
                    <input
                      type="text"
                      value={blackAgent}
                      onChange={(e) => setBlackAgent(e.target.value)}
                      onBlur={() => fetchAgentInfo(blackAgent, setBlackAgentInfo)}
                      placeholder="Enter Join39 username"
                      className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                    />
                    {blackAgentInfo?.description && (
                      <p className="text-xs text-gray-400 mt-1 italic">{blackAgentInfo.description}</p>
                    )}
                  </>
                ) : (
                  <select
                    value={blackAgent}
                    onChange={(e) => setBlackAgent(e.target.value)}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2"
                  >
                    <option value="">Select agent...</option>
                    {agents.map((a) => (
                      <option key={a.username} value={a.username}>
                        {a.name || a.username}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {error && <p className="text-red-400 text-sm">{error}</p>}

              <button
                onClick={startGame}
                className="w-full bg-blue-600 hover:bg-blue-700 font-semibold py-2 px-4 rounded"
              >
                Start Game
              </button>

              {!manualEntry && (
                <button
                  onClick={() => setManualEntry(true)}
                  className="w-full text-gray-400 text-sm hover:text-white"
                >
                  Enter username manually
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            {/* White Panel */}
            <div className="bg-gray-800 rounded-lg p-4 order-2 lg:order-1">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-4 h-4 bg-white rounded-full border border-gray-600" />
                <h3 className="font-semibold truncate">{whiteAgentInfo?.name || whiteAgent}</h3>
                {currentThinking === "white" && (
                  <span className="text-xs bg-yellow-600 px-2 py-0.5 rounded animate-pulse">
                    Thinking...
                  </span>
                )}
              </div>
              {whiteAgentInfo?.description && (
                <p className="text-xs text-gray-400 mb-3 italic">{whiteAgentInfo.description}</p>
              )}
              <div className="space-y-3 max-h-80 overflow-y-auto">
                {whiteMessages.map((msg, i) => (
                  <div key={i} className="bg-gray-700 rounded p-3">
                    <div className="text-sm font-mono text-blue-400 mb-1">Move: {msg.move}</div>
                    <p className="text-sm text-gray-300">{msg.reasoning}</p>
                  </div>
                ))}
                {whiteMessages.length === 0 && (
                  <p className="text-gray-500 text-sm">Waiting...</p>
                )}
              </div>
            </div>

            {/* Board */}
            <div className="lg:col-span-2 order-1 lg:order-2">
              <div className="bg-gray-800 rounded-lg p-4">
                <div className="max-w-md mx-auto">
                  <Chessboard
                    position={game.fen()}
                    arePiecesDraggable={false}
                    customBoardStyle={{
                      borderRadius: "4px",
                      boxShadow: "0 4px 6px rgba(0,0,0,0.3)",
                    }}
                  />
                </div>

                <div className="mt-4 text-center">
                  {gameOver ? (
                    <div className="space-y-3">
                      <p className="text-xl font-bold text-green-400">{getStatus()}</p>
                      <button
                        onClick={resetGame}
                        className="bg-blue-600 hover:bg-blue-700 font-semibold py-2 px-6 rounded"
                      >
                        New Game
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-2">
                      <span className="text-gray-400">
                        {game.turn() === "w" ? "White" : "Black"} to move
                      </span>
                      {isThinking && (
                        <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                      )}
                    </div>
                  )}
                  {error && <p className="text-red-400 mt-2">{error}</p>}
                </div>

                <div className="mt-4 text-sm">
                  <span className="text-gray-400">Moves: </span>
                  <span className="font-mono text-gray-300">
                    {messages.map((m) => m.move).join(" ") || "..."}
                  </span>
                </div>
              </div>
            </div>

            {/* Black Panel */}
            <div className="bg-gray-800 rounded-lg p-4 order-3">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-4 h-4 bg-gray-900 rounded-full border border-gray-600" />
                <h3 className="font-semibold truncate">{blackAgentInfo?.name || blackAgent}</h3>
                {currentThinking === "black" && (
                  <span className="text-xs bg-yellow-600 px-2 py-0.5 rounded animate-pulse">
                    Thinking...
                  </span>
                )}
              </div>
              {blackAgentInfo?.description && (
                <p className="text-xs text-gray-400 mb-3 italic">{blackAgentInfo.description}</p>
              )}
              <div className="space-y-3 max-h-80 overflow-y-auto">
                {blackMessages.map((msg, i) => (
                  <div key={i} className="bg-gray-700 rounded p-3">
                    <div className="text-sm font-mono text-blue-400 mb-1">Move: {msg.move}</div>
                    <p className="text-sm text-gray-300">{msg.reasoning}</p>
                  </div>
                ))}
                {blackMessages.length === 0 && (
                  <p className="text-gray-500 text-sm">Waiting...</p>
                )}
              </div>
            </div>
          </div>
        )}

        <p className="text-center text-gray-500 text-sm mt-8">
          Powered by <a href="https://join39.org" className="text-blue-400 hover:underline">Join39</a>
        </p>
      </div>
    </div>
  );
}
