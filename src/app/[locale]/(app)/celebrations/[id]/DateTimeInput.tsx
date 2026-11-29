"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarClock } from "lucide-react";
import { dmyToIsoLocal, isoLocalToDMY, maskDMY } from "./todoDates";

// A "dd/mm/yyyy hh:mm" date-time field. The native datetime-local input
// shows whatever order the browser locale uses (mm/dd for en-US), so the
// visible field is a masked text input instead, and the native input is only
// kept (invisible) to open the browser's calendar popup from the icon button.
// Submits `name` as "YYYY-MM-DDTHH:mm" — same value a datetime-local would.
export default function DateTimeInput({
  name,
  label,
  defaultValue,
  pickLabel,
  invalidMessage,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  pickLabel: string;
  invalidMessage: string;
}) {
  const [text, setText] = useState(() => isoLocalToDMY(defaultValue));
  const textRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const iso = dmyToIsoLocal(text);

  // Blocks the form submit (native validation bubble) on a half-typed or
  // impossible date instead of silently saving it as "no date".
  useEffect(() => {
    textRef.current?.setCustomValidity(iso === null ? invalidMessage : "");
  }, [iso, invalidMessage]);

  const openPicker = () => {
    const picker = pickerRef.current;
    if (!picker) return;
    picker.value = iso ?? "";
    try {
      picker.showPicker();
    } catch {
      picker.focus();
    }
  };

  return (
    <div className="relative flex items-center gap-2">
      <input
        ref={textRef}
        type="text"
        inputMode="numeric"
        aria-label={label}
        autoComplete="off"
        placeholder="dd/mm/yyyy hh:mm"
        value={text}
        onChange={(e) => setText(maskDMY(e.target.value))}
        className="input flex-1"
      />
      <button
        type="button"
        onClick={openPicker}
        title={pickLabel}
        aria-label={pickLabel}
        className="text-muted transition-colors hover:text-accent-dark"
      >
        <CalendarClock size={18} />
      </button>
      <input
        ref={pickerRef}
        type="datetime-local"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => setText(isoLocalToDMY(e.target.value))}
        className="pointer-events-none absolute right-0 bottom-0 h-0 w-0 opacity-0"
      />
      <input type="hidden" name={name} value={iso ?? ""} />
    </div>
  );
}
