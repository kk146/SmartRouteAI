import { CheckCircle2, Cpu, Database, Route } from 'lucide-react';
import type { Param2Status } from '../types';

interface AboutPageProps {
  param2Status: Param2Status | null;
}

export function AboutPage({ param2Status }: AboutPageProps) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="space-y-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
          BharatGen Embeddathon • IIT Bombay
        </div>
        <h1 className="text-3xl font-bold text-[#0B1220]">About SmartRoute AI</h1>
        <p className="text-base text-slate-600 leading-relaxed">
          SmartRoute AI helps Mumbai commuters discover multilingual road incidents and explore
          clearer routes using BharatGen Param 2 Embedding and conventional graph routing.
        </p>
      </div>

      <div className="grid sm:grid-cols-3 gap-5">
        <div className="saas-card p-5 space-y-2.5">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center">
            <Cpu className="w-5 h-5" />
          </div>
          <h2 className="font-semibold text-[#0B1220] text-sm">BharatGen Param 2</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Sole AI model used in the product for multilingual semantic search across Indian
            languages and English.
          </p>
        </div>

        <div className="saas-card p-5 space-y-2.5">
          <div className="w-10 h-10 rounded-xl bg-cyan-50 text-[#06B6D4] flex items-center justify-center">
            <Route className="w-5 h-5" />
          </div>
          <h2 className="font-semibold text-[#0B1220] text-sm">A* &amp; Dijkstra Routing</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Conventional graph algorithms compare corridor distance, simulated congestion, and
            active incident severity.
          </p>
        </div>

        <div className="saas-card p-5 space-y-2.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#10B981] flex items-center justify-center">
            <Database className="w-5 h-5" />
          </div>
          <h2 className="font-semibold text-[#0B1220] text-sm">Supabase pgvector</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Persists traffic reports, SHA-256 cached Param 2 vectors, and model call audit logs in
            Mumbai (<code>ap-south-1</code>).
          </p>
        </div>
      </div>

      <div className="saas-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0B1220]">Transparency &amp; Competition Rules</h2>
        <ul className="space-y-2.5 text-sm text-slate-600">
          {[
            'BharatGen Param 2 Embedding is the ONLY AI model integrated — zero external LLMs or AI rerankers.',
            'Road congestion baselines are clearly labelled simulated demonstration data weighted by active incidents.',
            'API credentials are kept strictly in server-side environment variables and never exposed to the browser.',
            `Current Param 2 adapter model: ${param2Status?.model ?? 'bharatgenai/Param2-Embedding-1.4B'} (${param2Status?.configured ? 'Connected' : 'Keyword baseline fallback active until PARAM2_API_URL is set'}).`,
          ].map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
