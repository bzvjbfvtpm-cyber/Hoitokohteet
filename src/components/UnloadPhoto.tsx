"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { currentWorkerToken } from "../domain/routing";
import type { UnloadCircle } from "../domain/types";

type UnloadPhotoProps = {
  siteId: string;
  circle: UnloadCircle | null;
  src?: string;
  editable?: boolean;
  onCircleChange?: (circle: UnloadCircle) => void;
};

export function photoUrl(siteId: string): string {
  const token = currentWorkerToken();
  const params = new URLSearchParams({ siteId });
  if (token) params.set("k", token);
  return `/api/photo?${params.toString()}`;
}

export function UnloadPhoto({ siteId, circle, src, editable = false, onCircleChange }: UnloadPhotoProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<UnloadCircle | null>(circle);

  useEffect(() => {
    setDraft(circle);
  }, [circle, siteId]);

  function point(event: PointerEvent<HTMLDivElement>): { x: number; y: number } | null {
    const box = frameRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return null;
    return {
      x: Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)),
      y: Math.min(1, Math.max(0, (event.clientY - box.top) / box.height)),
    };
  }

  function updateCircle(event: PointerEvent<HTMLDivElement>) {
    if (!editable || !drag.current) return;
    const next = point(event);
    if (!next) return;
    const dx = next.x - drag.current.x;
    const dy = next.y - drag.current.y;
    const radius = Math.max(0.04, Math.hypot(dx, dy));
    const circleNext = { x: drag.current.x, y: drag.current.y, r: radius };
    setDraft(circleNext);
    onCircleChange?.(circleNext);
  }

  return (
    <div
      ref={frameRef}
      className="unload-photo"
      data-testid="unload-photo"
      onPointerDown={(event) => {
        if (!editable) return;
        const start = point(event);
        if (!start) return;
        drag.current = start;
        event.currentTarget.setPointerCapture(event.pointerId);
        const circleNext = { x: start.x, y: start.y, r: 0.08 };
        setDraft(circleNext);
        onCircleChange?.(circleNext);
      }}
      onPointerMove={updateCircle}
      onPointerUp={() => {
        drag.current = null;
      }}
    >
      <img src={src ?? photoUrl(siteId)} alt="Purkupaikka" />
      {draft ? (
        <span
          className="unload-circle"
          style={{
            left: `${draft.x * 100}%`,
            top: `${draft.y * 100}%`,
            width: `${draft.r * 200}%`,
            aspectRatio: "1",
          }}
        />
      ) : null}
    </div>
  );
}
