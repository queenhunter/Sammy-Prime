import React from "react";
import { Layers } from "lucide-react";

interface ModulePlaceholderProps {
  title: string;
  description: string;
}

export const ModulePlaceholder: React.FC<ModulePlaceholderProps> = ({
  title,
  description,
}) => {
  return (
    <div className="card">
      <div className="empty-state">
        <Layers size={34} color="#D4AF37" style={{ margin: "0 auto" }} />
        <div className="empty-state-title">{title}</div>
        <div className="empty-state-desc">{description}</div>
        <div style={{ marginTop: "16px" }}>
          <span className="badge badge-gold">Phase 1 Navigation Ready</span>
        </div>
      </div>
    </div>
  );
};
