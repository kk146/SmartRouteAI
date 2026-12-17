import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Compass,
  Globe2,
  MapPin,
  Navigation,
  Route,
  ShieldAlert,
} from 'lucide-react';
import { TrafficMap2D } from '../components/TrafficMap2D';
import { api, type NetworkEdge, type PublicIncident } from '../services/api';
import type { Param2Status, RoadNode, RouteOption } from '../types';

interface LandingPageProps {
  param2Status: Param2Status | null;
}

export function LandingPage(_props: LandingPageProps) {
  const [nodes, setNodes] = useState<RoadNode[]>([]);
  const [edges, setEdges] = useState<NetworkEdge[]>([]);
  const [incidents, setIncidents] = useState<PublicIncident[]>([]);
  const [previewRoute, setPreviewRoute] = useState<RouteOption | null>(null);

  useEffect(() => {
    Promise.all([
      api.getRoadNetwork(),
      api.getIncidents({ status: 'active' }),
      api.planRoutes({ originId: 'iit_powai', destinationId: 'csmt', travelMode: 'car' }),
    ])
      .then(([net, inc, plan]) => {
        setNodes(net.nodes);
        setEdges(net.edges);
        setIncidents(inc.incidents);
        setPreviewRoute(plan.routes[0] ?? null);
      })
      .catch(() => {});
  }, []);

  return (
    <div>
      {/* 1. HERO SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-16 lg:pb-20">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 space-y-6">
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#0B1220] leading-[1.1]">
              Navigate Smarter.
              <br />
              <span className="text-[#2563EB]">Travel Better.</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
              Discover smarter routes, explore traffic conditions, and find relevant road alerts
              across Mumbai.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/route-planner" className="btn-primary !px-5 !py-3">
                Plan Your Route
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/traffic-updates" className="btn-secondary !px-5 !py-3">
                Explore Traffic Updates
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <TrafficMap2D
              nodes={nodes}
              edges={edges}
              incidents={incidents}
              routes={previewRoute ? [previewRoute] : []}
              selectedRouteId={previewRoute?.id}
              heightClass="h-[380px] sm:h-[430px]"
            />
          </div>
        </div>
      </section>

      {/* 2. HOW IT WORKS (3 Steps Only) */}
      <section className="bg-white border-y border-slate-200/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-xl mx-auto space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0B1220]">How It Works</h2>
            <p className="text-sm text-slate-500">
              Three simple steps to plan a clearer journey across Mumbai.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                num: '1',
                icon: MapPin,
                title: 'Choose Your Journey',
                desc: 'Enter your starting location and destination.',
              },
              {
                num: '2',
                icon: Compass,
                title: 'Explore Route Conditions',
                desc: 'View available routes and relevant road incidents.',
              },
              {
                num: '3',
                icon: Navigation,
                title: 'Travel Informed',
                desc: 'Compare route information and make better travel decisions.',
              },
            ].map((step) => (
              <div key={step.num} className="saas-card p-6 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center">
                  <step.icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-semibold text-[#0B1220]">
                  {step.num}. {step.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. KEY CAPABILITIES (3 Compact Feature Cards Only) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
        <div className="text-center max-w-xl mx-auto space-y-2">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0B1220]">Key Capabilities</h2>
          <p className="text-sm text-slate-500">
            Built for Indian commuters with multilingual semantic search powered by BharatGen Param 2.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              icon: Route,
              color: 'text-[#2563EB] bg-blue-50',
              title: 'Smart Route Discovery',
              desc: 'Explore available routes between locations.',
            },
            {
              icon: Globe2,
              color: 'text-[#06B6D4] bg-cyan-50',
              title: 'Multilingual Incident Search',
              desc: 'Find relevant road reports using natural-language queries.',
            },
            {
              icon: ShieldAlert,
              color: 'text-[#10B981] bg-emerald-50',
              title: 'Traffic Awareness',
              desc: 'Understand reported road disruptions and clearly labelled simulated congestion information.',
            },
          ].map((cap) => (
            <div key={cap.title} className="saas-card p-6 space-y-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${cap.color}`}>
                <cap.icon className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-[#0B1220]">{cap.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{cap.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. FINAL CTA SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="rounded-3xl bg-[#0B1220] px-6 py-12 sm:px-12 text-center space-y-5 shadow-lg">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">
            Make Every Journey Smarter.
          </h2>
          <p className="text-sm text-slate-300 max-w-md mx-auto">
            Compare Mumbai routes and explore multilingual road alerts in seconds.
          </p>
          <div>
            <Link to="/route-planner" className="btn-primary !px-6 !py-3">
              Start Planning
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
