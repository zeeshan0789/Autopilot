import { useState } from "react";
import { Button } from "./components.jsx";

export function CopyButton({ text, label = "Copy" }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Button variant="secondary" onClick={copy}>
      {copied ? "Copied" : label}
    </Button>
  );
}

export function Snippet({ text }) {
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-xl bg-code p-3 pr-20 text-xs text-code-text">{text}</pre>
      <div className="absolute right-2 top-2">
        <CopyButton text={text} />
      </div>
    </div>
  );
}