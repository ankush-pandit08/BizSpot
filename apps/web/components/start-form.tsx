"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { EXAMPLE, PROMPT_KEY } from "@/lib/pilot";

export function StartForm() {
  const router = useRouter();
  const [text, setText] = useState("");

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      if (text.trim()) sessionStorage.setItem(PROMPT_KEY, text.trim());
    } catch {
      // The dashboard still supports manual entry when storage is disabled.
    }
    router.push("/discover");
  }

  return (
    <form className="start-form" onSubmit={start}>
      <label htmlFor="landing-prompt">Describe your business plan</label>
      <textarea
        id="landing-prompt"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="e.g. A bakery near a market in Pune with ₹8 lakh to invest."
        maxLength={600}
        rows={3}
      />
      <div className="actions">
        <button className="button" type="submit">
          Explore locations <ArrowRight size={18} />
        </button>
        <button
          className="text-button"
          type="button"
          onClick={() => setText(EXAMPLE)}
        >
          Use an example
        </button>
      </div>
    </form>
  );
}
