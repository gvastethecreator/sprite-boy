import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import React from "react";
import { SpriteAnimation } from "../../../types";
import { Film, Plus, Copy, Trash2, Clapperboard, ChevronRight } from "lucide-react";

interface AnimationListProps {
  animations?: SpriteAnimation[];
  activeAnimationId?: string | null;
  onAddAnimation?: () => void;
  onSelectAnimation?: (id: string | null) => void;
  onDeleteAnimation?: (id: string) => void;
  onDuplicateAnimation?: (id: string) => void;
}

const SectionHeader = ({
  title,
  icon: Icon,
  colorClass = "text-signal-text",
  action,
}: {
  title: string;
  icon?: any;
  colorClass?: string;
  action?: React.ReactNode;
}) => (
  <div className="h-11 bg-surface-elevated/50 flex items-center justify-between px-4 shrink-0 select-none border-b border-border/30">
    <div className="flex items-center gap-2">
      {Icon && <Icon size={18} className={colorClass} />}
      <span className="text-sm font-semibold text-foreground tracking-wide">{ui(title)}</span>
    </div>
    {ui(action)}
  </div>
);

const AnimationList: React.FC<AnimationListProps> = ({
  animations,
  activeAnimationId,
  onAddAnimation,
  onSelectAnimation,
  onDeleteAnimation,
  onDuplicateAnimation,
}) => (
  <div className="flex-1 flex flex-col min-h-0 border-b border-border/20">
    <SectionHeader
      title={phrase("Animations")}
      icon={Film}
      colorClass="text-signal-text"
      action={
        <Button variant="ghost"
          onClick={onAddAnimation}
          className="p-2"
        >
          <Plus size={18} />
        </Button>
      }
    />
    <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-2">
      {animations && animations.length > 0 ? (
        animations.map((anim) => (
          <div
            key={anim.id}
            onClick={() => onSelectAnimation?.(activeAnimationId === anim.id ? null : anim.id)}
            className={`
                            flex items-center justify-between px-3 py-3 cursor-pointer group select-none rounded-lg transition-all border
                            ${
                              activeAnimationId === anim.id
                                ? "bg-signal/10 border-signal/30 text-foreground shadow-sm"
                                : "bg-transparent border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground hover:border-border/50"
                            }
                        `}
          >
            <div className="flex items-center gap-3 truncate min-w-0">
              <div
                className={`p-1.5 rounded-md ${activeAnimationId === anim.id ? "bg-signal text-signal-foreground" : "bg-secondary text-muted-foreground group-hover:text-foreground"}`}
              >
                <Film size={14} />
              </div>
              <span className="text-xs font-semibold truncate">{anim.name}</span>
            </div>

            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <Button variant="ghost"
                onClick={(e) => {
                  e.stopPropagation();
                  onDuplicateAnimation?.(anim.id);
                }}
                className="p-1.5"
              >
                <Copy size={14} />
              </Button>
              <Button variant="ghost"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteAnimation?.(anim.id);
                }}
                className="hover:text-destructive-text p-1.5"
              >
                <Trash2 size={14} />
              </Button>
            </div>

            {activeAnimationId === anim.id && (
              <ChevronRight size={16} className="text-signal-text opacity-50 group-hover:opacity-0" />
            )}
          </div>
        ))
      ) : (
        <div className="h-full flex flex-col items-center justify-center p-6 text-center text-muted-foreground opacity-40">
          <Clapperboard size={40} className="mb-4 stroke-1" />
          <p className="text-sm font-medium text-foreground">{phrase("No animations")}</p>
        </div>
      )}
    </div>
  </div>
);

export default AnimationList;
