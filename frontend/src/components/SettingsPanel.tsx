import { useEffect, useState } from "react";
import { ProviderInfo } from "../types";
import { getProviders, setProvider } from "../utils/api";

export default function SettingsPanel() {
  const [info, setInfo] = useState<ProviderInfo>({
    active: "gemini",
    available: [],
  });

  const load = async () => {
    try {
      setInfo(await getProviders());
    } catch {
      /* backend offline */
    }
  };

  useEffect(() => {
    load();
  }, []);

  const change = async (p: string) => {
    await setProvider(p);
    setInfo((prev) => ({ ...prev, active: p }));
  };

  const label: Record<string, string> = {
    openai: "OpenAI",
    gemini: "Gemini",
    anthropic: "Anthropic",
  };

  return (
    <div className="settings-panel">
      <span className="settings-label">LLM</span>
      <div className="provider-chips">
        {info.available.map((p) => (
          <button
            key={p}
            className={`chip ${p === info.active ? "active" : ""}`}
            onClick={() => change(p)}
          >
            {label[p] || p}
          </button>
        ))}
      </div>
    </div>
  );
}
