import { useEffect, useRef, type ReactNode } from "react";

type DrawerProps = {
  labelledBy: string;
  testId: string;
  onClose: () => void;
  children: ReactNode;
};

export function Drawer({ labelledBy, testId, onClose, children }: DrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    bodyRef.current?.scrollTo(0, 0);
  }, [labelledBy]);

  return (
    <div className="drawer-root">
      <button type="button" className="drawer-backdrop" aria-label="Sulje paneeli" onClick={onClose} />
      <div className="drawer" role="dialog" aria-modal="true" aria-labelledby={labelledBy} data-testid={testId}>
        <div className="drawer-scroll" ref={bodyRef}>
          <div className="drawer-handle" aria-hidden="true" />
          <button ref={closeRef} type="button" className="icon-btn drawer-close" onClick={onClose} aria-label="Sulje">
            ×
          </button>
          {children}
        </div>
      </div>
    </div>
  );
}
