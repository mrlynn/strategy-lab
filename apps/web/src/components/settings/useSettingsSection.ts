"use client";

import type { AppSettings, SettingsSection } from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, useTransition } from "react";
import { resetSettings, saveSettings } from "@/app/settings/actions";

export type SaveState = "idle" | "saving" | "saved" | "error";

/**
 * One section's values, saved the moment they change (like macOS: no Save
 * button). Saves run one after another, so the last change always wins.
 */
export function useSettingsSection<K extends SettingsSection>(section: K, initial: AppSettings[K]) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [state, setState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const queue = useRef(Promise.resolve());

  const persist = useCallback(
    (next: AppSettings[K]) => {
      setState("saving");
      queue.current = queue.current.then(async () => {
        const res = await saveSettings(section, next);
        if (res.ok) {
          setState("saved");
          setError(null);
          setValue(res.value);
          startTransition(() => router.refresh());
        } else {
          setState("error");
          setError(res.error);
        }
      });
    },
    [router, section],
  );

  /** Change some values and save. */
  const update = useCallback(
    (patch: Partial<AppSettings[K]> | ((v: AppSettings[K]) => AppSettings[K])) => {
      setValue((v) => {
        const next = typeof patch === "function" ? patch(v) : { ...v, ...patch };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const reset = useCallback(() => {
    setState("saving");
    queue.current = queue.current.then(async () => {
      const res = await resetSettings(section);
      if (res.ok) {
        setValue(res.value);
        setState("saved");
        startTransition(() => router.refresh());
      } else {
        setState("error");
        setError(res.error);
      }
    });
  }, [router, section]);

  return { value, update, reset, state, error };
}
