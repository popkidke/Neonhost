import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Eye,
  EyeOff,
  Plus,
  Trash2,
  Settings2,
  Info,
  CircleAlert,
} from "lucide-react";
import {
  NEON_MD_PRESETS,
  RESERVED_KEYS,
  type EnvPreset,
} from "@/lib/envPresets";

export type EnvVar = { id: string; key: string; value: string; secret?: boolean };

type Props = {
  vars: EnvVar[];
  onChange: (next: EnvVar[]) => void;
};

const KEY_RE = /^[A-Z][A-Z0-9_]*$/;

const newRow = (key = "", value = "", secret = false): EnvVar => ({
  id: crypto.randomUUID(),
  key,
  value,
  secret,
});

export function EnvVarsEditor({ vars, onChange }: Props) {
  const [revealed, setRevealed] = useState<Set<string>>(new Set());

  const usedKeys = useMemo(
    () => new Set(vars.map((v) => v.key.toUpperCase()).filter(Boolean)),
    [vars],
  );

  const addPreset = (p: EnvPreset) => {
    if (usedKeys.has(p.key)) return;
    onChange([...vars, newRow(p.key, p.defaultValue, p.secret)]);
  };

  const addBlank = () => onChange([...vars, newRow()]);

  const update = (id: string, patch: Partial<EnvVar>) => {
    onChange(
      vars.map((v) =>
        v.id === id
          ? {
              ...v,
              ...patch,
              key: patch.key !== undefined ? patch.key.toUpperCase() : v.key,
            }
          : v,
      ),
    );
  };

  const remove = (id: string) => onChange(vars.filter((v) => v.id !== id));

  const toggleReveal = (id: string) => {
    setRevealed((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const availablePresets = NEON_MD_PRESETS.filter((p) => !usedKeys.has(p.key));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Settings2 className="h-4 w-4 text-primary" />
          <Label className="text-base">Environment variables</Label>
          <Badge variant="outline" className="text-xs">
            {vars.length}
          </Badge>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={addBlank}>
          <Plus className="h-3.5 w-3.5" />
          Add custom
        </Button>
      </div>

      {/* Editor rows */}
      <div className="space-y-2">
        {vars.length === 0 && (
          <div className="rounded-lg border border-dashed border-border bg-surface/30 p-6 text-center text-sm text-muted-foreground">
            No env vars yet. Tap a NEON-MD preset below or add a custom one.
          </div>
        )}

        {vars.map((v) => {
          const isReveal = revealed.has(v.id);
          const isReserved = RESERVED_KEYS.has(v.key);
          const keyInvalid = v.key.length > 0 && !KEY_RE.test(v.key);
          const dupCount = vars.filter(
            (x) => x.key && x.key === v.key,
          ).length;
          const dup = v.key && dupCount > 1;

          return (
            <div
              key={v.id}
              className="group rounded-xl border border-border bg-surface/40 p-3 transition-colors hover:border-primary/40"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                <div className="sm:w-[42%]">
                  <Input
                    value={v.key}
                    onChange={(e) => update(v.id, { key: e.target.value })}
                    placeholder="VAR_NAME"
                    maxLength={64}
                    className="font-mono text-xs h-9"
                    aria-invalid={keyInvalid || dup || isReserved}
                    disabled={isReserved}
                  />
                  {(keyInvalid || dup || isReserved) && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-destructive">
                      <CircleAlert className="h-3 w-3" />
                      {isReserved
                        ? "Reserved — set above"
                        : dup
                          ? "Duplicate key"
                          : "UPPER_SNAKE_CASE only"}
                    </p>
                  )}
                </div>

                <div className="flex flex-1 items-start gap-2">
                  <div className="relative flex-1">
                    {v.secret && !isReveal ? (
                      <Input
                        type="password"
                        value={v.value}
                        onChange={(e) => update(v.id, { value: e.target.value })}
                        placeholder="value"
                        className="font-mono text-xs h-9 pr-10"
                      />
                    ) : v.value.length > 60 ? (
                      <Textarea
                        value={v.value}
                        onChange={(e) => update(v.id, { value: e.target.value })}
                        placeholder="value"
                        rows={2}
                        className="font-mono text-xs pr-10 min-h-[36px]"
                      />
                    ) : (
                      <Input
                        value={v.value}
                        onChange={(e) => update(v.id, { value: e.target.value })}
                        placeholder="value"
                        className="font-mono text-xs h-9 pr-10"
                      />
                    )}
                    {v.secret && (
                      <button
                        type="button"
                        onClick={() => toggleReveal(v.id)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        aria-label={isReveal ? "Hide value" : "Reveal value"}
                      >
                        {isReveal ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    )}
                  </div>

                  <TooltipProvider delayDuration={200}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => update(v.id, { secret: !v.secret })}
                          className="h-9 w-9 shrink-0"
                          aria-pressed={v.secret}
                        >
                          {v.secret ? (
                            <EyeOff className="h-4 w-4 text-primary" />
                          ) : (
                            <Eye className="h-4 w-4 text-muted-foreground" />
                          )}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="top">
                        {v.secret ? "Marked as secret" : "Mark as secret"}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => remove(v.id)}
                    className="h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive"
                    aria-label="Remove"
                    disabled={isReserved}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Preset chips */}
      {availablePresets.length > 0 && (
        <div className="rounded-xl border border-border bg-gradient-card p-4">
          <div className="mb-3 flex items-center gap-2">
            <Info className="h-3.5 w-3.5 text-primary" />
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              NEON-MD presets — tap to add
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {availablePresets.map((p) => (
              <TooltipProvider key={p.key} delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => addPreset(p)}
                      className="group inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/60 px-3 py-1.5 font-mono text-xs transition-all hover:border-primary hover:bg-primary/10 hover:text-primary hover:shadow-glow"
                    >
                      <Plus className="h-3 w-3 opacity-50 group-hover:opacity-100" />
                      {p.key}
                      {p.core && (
                        <span className="ml-1 rounded-full bg-primary/20 px-1.5 py-0 text-[9px] font-semibold text-primary">
                          CORE
                        </span>
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-xs">
                    <div className="font-mono text-xs font-semibold">{p.key}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {p.description}
                    </div>
                    {p.defaultValue && (
                      <div className="text-xs mt-1">
                        Default:{" "}
                        <span className="font-mono">{p.defaultValue}</span>
                      </div>
                    )}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
