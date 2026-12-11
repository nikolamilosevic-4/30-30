import { useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, Copy } from "lucide-react";
import { openPublication, publicationLinks } from "./publication-links";
import type {
  ResearchItem,
  ResearchRecord,
  ResearchReference,
} from "./research";

export function FindPublication({
  item,
  record,
  references,
}: {
  item: ResearchItem;
  record: ResearchRecord;
  references: ResearchReference[];
}) {
  const { citation, links } = publicationLinks(item, record, references);
  const [open, setOpen] = useState(false),
    [message, setMessage] = useState(""),
    [manualCopy, setManualCopy] = useState(false);
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    menuId = useId();
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    root.current
      ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
      ?.focus();
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return (
    <div
      className="publication-control"
      ref={root}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          setOpen(false);
      }}
      onKeyDownCapture={(e) => {
        if (!open) return;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
          return;
        }
        const buttons = [
          ...root.current!.querySelectorAll<HTMLButtonElement>(
            '[role="menuitem"]',
          ),
        ];
        const index = buttons.indexOf(
          document.activeElement as HTMLButtonElement,
        );
        const next =
          e.key === "ArrowDown"
            ? (index + 1) % buttons.length
            : e.key === "ArrowUp"
              ? (index - 1 + buttons.length) % buttons.length
              : e.key === "Home"
                ? 0
                : e.key === "End"
                  ? buttons.length - 1
                  : -1;
        if (next >= 0) {
          e.preventDefault();
          buttons[next]?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="button publication-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (!open && ["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        Find publication <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Find publication"
          className="publication-menu"
        >
          {links.map((link) => (
            <button
              key={link.url}
              type="button"
              role="menuitem"
              className={link.verified ? "verified-doi" : ""}
              data-publication-url={link.url}
              title="Open in a new tab"
              onClick={(e) => {
                if (openPublication(link.url, e.nativeEvent)) close();
              }}
            >
              <span>
                {link.label}
                {link.detail && <small>{link.detail}</small>}
              </span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            onClick={async (e) => {
              if (!e.nativeEvent.isTrusted) return;
              close();
              try {
                await navigator.clipboard.writeText(citation);
                setMessage("Citation copied.");
                setManualCopy(false);
              } catch {
                setMessage("Select and copy the citation below.");
                setManualCopy(true);
              }
            }}
          >
            <span>Copy citation</span>
            <Copy size={14} aria-hidden="true" />
          </button>
        </div>
      )}
      <span className="publication-feedback" role="status">
        {message}
      </span>
      {manualCopy && (
        <textarea
          aria-label="Citation to copy"
          readOnly
          value={citation}
          rows={3}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  );
}
