import React, { useEffect, useRef, useState } from "react";

export interface SearchOption {
  id: number;
  label: string;
  sublabel?: string;
}

interface TallySearchSelectProps {
  placeholder?: string;
  valueLabel?: string;
  onSearch: (query: string) => Promise<SearchOption[]>;
  onSelect: (option: SearchOption) => void;
  onAltCreate?: () => void;
}

export const TallySearchSelect: React.FC<TallySearchSelectProps> = ({
  placeholder = "Type to search...",
  valueLabel = "",
  onSearch,
  onSelect,
  onAltCreate,
}) => {
  const [query, setQuery] = useState(valueLabel);
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<SearchOption[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(valueLabel);
  }, [valueLabel]);

  useEffect(() => {
    let cancelled = false;
    if (!open) return;
    onSearch(query).then((res) => {
      if (!cancelled) {
        setOptions(res);
        setActiveIdx(0);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [query, open, onSearch]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.altKey && e.key.toLowerCase() === "c" && onAltCreate) {
      e.preventDefault();
      setOpen(false);
      onAltCreate();
      return;
    }
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter") {
        setOpen(true);
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((prev) => Math.min(prev + 1, Math.max(options.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (options[activeIdx]) {
        onSelect(options[activeIdx]);
        setQuery(options[activeIdx].label);
        setOpen(false);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} style={{ position: "relative", width: "100%" }}>
      <input
        type="text"
        className="input"
        placeholder={placeholder}
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
        style={{ width: "100%" }}
      />
      {open && (
        <div
          style={{
            position: "absolute",
            top: "100%",
            left: 0,
            right: 0,
            zIndex: 50,
            background: "var(--bg-elevated)",
            border: "1px solid var(--gold-primary)",
            borderRadius: "6px",
            marginTop: "2px",
            maxHeight: "220px",
            overflowY: "auto",
            boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
          }}
        >
          {options.length === 0 ? (
            <div style={{ padding: "8px 12px", fontSize: "12px", color: "var(--text-muted)" }}>
              No matches found.{onAltCreate ? " Press Alt+C to create." : ""}
            </div>
          ) : (
            options.map((opt, idx) => (
              <div
                key={opt.id}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(opt);
                  setQuery(opt.label);
                  setOpen(false);
                }}
                onMouseEnter={() => setActiveIdx(idx)}
                style={{
                  padding: "7px 12px",
                  cursor: "pointer",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: "13px",
                  background: idx === activeIdx ? "rgba(212, 175, 55, 0.18)" : "transparent",
                  color: idx === activeIdx ? "var(--gold-light)" : "var(--text-primary)",
                }}
              >
                <span>{opt.label}</span>
                {opt.sublabel && (
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    {opt.sublabel}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
