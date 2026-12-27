"use client";

import React from "react";
import type { RobotController } from "./robotScene";

interface FaqRobotProps {
  /** Opens the existing FAQ drawer. */
  onOpen: () => void;
  /** Accessible label (existing "Open FAQs" translation). */
  label: string;
  id?: string;
}

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Floating 3D robot that replaces the FAQs pill. three.js is loaded lazily (separate chunk, after the
 * page is idle). Until then — and on devices without WebGL — a lightweight static robot is shown.
 * The whole robot is one native <button>, so click, Enter and Space all open the FAQ drawer.
 */
export default function FaqRobot({ onOpen, label, id }: FaqRobotProps) {
  const stageRef = React.useRef<HTMLDivElement>(null);
  const controllerRef = React.useRef<RobotController | null>(null);
  const [mode, setMode] = React.useState<"static" | "3d">("static");

  React.useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !supportsWebGL()) return;
    let cancelled = false;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const load = () => {
      import("./robotScene")
        .then(({ createRobot }) => {
          if (cancelled) return;
          controllerRef.current = createRobot(stage, { reducedMotion, maxPixelRatio: 2 });
          setMode("3d");
        })
        .catch(() => {
          // Keep the static robot.
        });
    };
    // Defer until the page is idle (Safari has no requestIdleCallback: fall back to a timer).
    const hasIdle = "requestIdleCallback" in window;
    const handle = hasIdle ? window.requestIdleCallback(load, { timeout: 2500 }) : window.setTimeout(load, 1200);
    return () => {
      cancelled = true;
      if (hasIdle) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, []);

  const pointerFromEvent = (event: React.PointerEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
      y: ((event.clientY - rect.top) / rect.height) * 2 - 1,
    };
  };

  return (
    <div
      className="pointer-events-none fixed right-3 z-40 sm:right-5"
      style={{ bottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
    >
      <button
        type="button"
        id={id}
        aria-label={label}
        onClick={() => {
          controllerRef.current?.acknowledge();
          onOpen();
        }}
        onPointerEnter={(event) => {
          if (event.pointerType !== "mouse") return;
          controllerRef.current?.greet();
          controllerRef.current?.setPointer(pointerFromEvent(event));
        }}
        onPointerMove={(event) => {
          if (event.pointerType === "mouse") controllerRef.current?.setPointer(pointerFromEvent(event));
        }}
        onPointerLeave={() => controllerRef.current?.setPointer(null)}
        className="group pointer-events-auto relative block cursor-pointer rounded-3xl bg-transparent p-0 transition-transform duration-300 ease-out hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40 focus-visible:ring-offset-2 active:scale-95 motion-reduce:transition-none"
      >
        {/* Tooltip on hover / keyboard focus only */}
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full right-1 mb-1 whitespace-nowrap rounded-lg bg-[#111111] px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-md transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          How can I help?
        </span>

        <span className="relative block h-[74px] w-[64px] sm:h-[96px] sm:w-[84px] lg:h-[112px] lg:w-[98px]">
          {/* Soft contact shadow under the floating robot */}
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 mx-auto h-2.5 w-3/5 rounded-[50%] bg-black/25 blur-[5px] motion-safe:animate-[robot-shadow_4.6s_ease-in-out_infinite]"
          />
          <span ref={stageRef} aria-hidden="true" className="absolute inset-0" />
          {mode === "static" && <StaticRobot />}
        </span>
      </button>
    </div>
  );
}

/** Static fallback in the same monochrome style (also shown while three.js loads). */
function StaticRobot() {
  return (
    <svg viewBox="0 0 100 116" aria-hidden="true" className="absolute inset-0 h-full w-full">
      <defs>
        <radialGradient id="faq-robot-ceramic" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="70%" stopColor="#ecebe8" />
          <stop offset="100%" stopColor="#c9c9c6" />
        </radialGradient>
        <linearGradient id="faq-robot-visor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2a2a2a" />
          <stop offset="55%" stopColor="#050505" />
        </linearGradient>
      </defs>
      <line x1="38" y1="18" x2="35" y2="5" stroke="#1b1b1b" strokeWidth="2" strokeLinecap="round" />
      <line x1="62" y1="18" x2="65" y2="5" stroke="#1b1b1b" strokeWidth="2" strokeLinecap="round" />
      <circle cx="35" cy="5" r="3" fill="#1b1b1b" />
      <circle cx="65" cy="5" r="3" fill="#1b1b1b" />
      <ellipse cx="50" cy="84" rx="21" ry="23" fill="url(#faq-robot-ceramic)" />
      <ellipse cx="27" cy="80" rx="6" ry="12" transform="rotate(16 27 80)" fill="url(#faq-robot-ceramic)" />
      <ellipse cx="73" cy="80" rx="6" ry="12" transform="rotate(-16 73 80)" fill="url(#faq-robot-ceramic)" />
      <ellipse cx="17" cy="38" rx="4" ry="7" fill="#1b1b1b" />
      <ellipse cx="83" cy="38" rx="4" ry="7" fill="#1b1b1b" />
      <ellipse cx="50" cy="38" rx="33" ry="26" fill="url(#faq-robot-ceramic)" />
      <rect x="24" y="28" width="52" height="20" rx="10" fill="url(#faq-robot-visor)" />
      <ellipse cx="40" cy="38" rx="4.2" ry="6" fill="#ffffff" />
      <ellipse cx="60" cy="38" rx="4.2" ry="6" fill="#ffffff" />
    </svg>
  );
}
