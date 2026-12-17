import { CheckCircle2, Cpu, Info } from 'lucide-react';
import type { Param2Status } from '../types';

interface StatusBannerProps {
  param2Status: Param2Status | null;
  compact?: boolean;
}

export function StatusBanner({ param2Status, compact = false }: StatusBannerProps) {
  if (!param2Status) return null;

  return (
    <div
      className={`rounded-xl border px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3 ${
        param2Status.configured
          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
          : 'bg-cyan-500/10 border-cyan-500/25 text-slate-200'
      }`}
    >
      <div className="flex items-center gap-2.5">
        {param2Status.configured ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        ) : (
          <Cpu className="w-4 h-4 text-cyan-400 shrink-0" />
        )}
        <div>
          {param2Status.configured ? (
            <span>
              <strong>BharatGen Param 2 Connected:</strong>{' '}
              <code className="text-cyan-300">{param2Status.model}</code> (
              {param2Status.embeddedIncidentsCount}/{param2Status.totalIncidentsCount} reports embedded)
            </span>
          ) : (
            <span>
              <strong>BharatGen Param 2 Embedding</strong> (
              <code className="text-cyan-300">{param2Status.model}</code>) • Exclusive AI Model
              Adapter
            </span>
          )}
        </div>
      </div>

      {!compact && (
        <div className="flex items-center gap-1.5 text-slate-300">
          <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>Road congestion uses simulated Mumbai demo data + active incident reports.</span>
        </div>
      )}
    </div>
  );
}
