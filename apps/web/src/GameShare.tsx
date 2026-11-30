import { useState } from "react";
import { Share2 } from "lucide-react";

export function GameShare({ id, name }: { id: string; name: string }) {
  const [status, setStatus] = useState("");
  const [manual, setManual] = useState(false);
  const url = new URL(`/play/${encodeURIComponent(id)}`, window.location.origin).href;
  async function share() {
    setStatus("");
    setManual(false);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: name, url });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Free Play link copied.");
    } catch {
      setManual(true);
      setStatus("Copy the Free Play link below.");
    }
  }
  return <div className="game-share">
    <button type="button" className="action action-light" onClick={() => void share()}><Share2 size={17} aria-hidden="true" /> Share game</button>
    <span role="status">{status}</span>
    {manual && <label>Free Play link <input type="url" readOnly value={url} onFocus={event => event.currentTarget.select()} /></label>}
  </div>;
}
