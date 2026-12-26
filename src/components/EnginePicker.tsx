"use client";

import { useState } from "react";
import { EngineSchema, type Engine } from "@/lib/schema/project";

export function EnginePicker({ initial }: { initial: Engine }) {
  const [engine, setEngine] = useState<Engine>(initial);
  return (
    <fieldset>
      <legend className="mb-3 text-lg font-bold">מנוע רינדור</legend>
      <div className="flex flex-wrap gap-6">
        {EngineSchema.options.map((option) => (
          <label key={option} className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="engine"
              value={option}
              checked={engine === option}
              onChange={() => setEngine(option)}
              className="size-4 accent-[#fca311]"
            />
            <bdi>{option === "remotion" ? "Remotion" : "Hyperframes"}</bdi>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
