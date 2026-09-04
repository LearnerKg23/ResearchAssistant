import { Citation } from "../types";

interface StreamCallbacks {
  onToken: (token: string) => void;
  onCitations: (citations: Citation[]) => void;
  onDone: () => void;
  onError: (error: Error) => void;
}

export async function handleStream(
  response: Response,
  callbacks: StreamCallbacks
) {
  const reader = response.body?.getReader();
  if (!reader) return callbacks.onError(new Error("No readable stream"));

  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        try {
          const data = JSON.parse(line.slice(6));
          if (data.type === "citations") callbacks.onCitations(data.data);
          else if (data.type === "token") callbacks.onToken(data.data);
          else if (data.type === "done") callbacks.onDone();
        } catch {
          /* skip malformed chunks */
        }
      }
    }
  } catch (err) {
    callbacks.onError(err as Error);
  }
}
