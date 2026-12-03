import { useEffect, useState } from "react";
import { api } from "./api.js";

let cached = null;


export function useSignupMode() {
  const [mode, setMode] = useState(cached);
  useEffect(() => {
    if (cached) return;
    api("/api/auth/config")
      .then((config) => {
        cached = config.signup_mode;
        setMode(cached);
      })
      .catch(() => {});
  }, []);
  return mode;
}