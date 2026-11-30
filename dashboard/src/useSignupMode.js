import { useEffect, useState } from "react";
import { api } from "./api.js";

let cached = null;

// "open", "invite" or "closed": what the server says about signup. Asked once per page load.
export function useSignupMode() {
  const [mode, setMode] = useState(cached);
  useEffect(() => {
    if (cached) return;
    api("/api/auth/config")
      .then((config) => {
        cached = config.signup_mode;
        setMode(cached);
      })
      .catch(() => {}); // without an answer the invites link just stays hidden
  }, []);
  return mode;
}