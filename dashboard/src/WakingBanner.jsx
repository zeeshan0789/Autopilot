import { useEffect, useState } from "react";
import { onWaking } from "./api.js";

export default function WakingBanner() {
  const [waking, setWaking] = useState(false);
  useEffect(() => onWaking(setWaking), []);
  if (!waking) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[70] animate-fade bg-indigo-600 px-4 py-2 text-center text-sm text-on-accent">
      The server is waking up. The free hosting sleeps when nobody uses it, and this takes up to a minute.
    </div>
  );
}