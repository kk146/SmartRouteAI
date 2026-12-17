import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Compass, Eye, Pause, Play, RotateCcw } from 'lucide-react';
import type { NetworkEdge, PublicIncident } from '../services/api';
import type { RoadNode, RouteOption } from '../types';

interface CityScene3DProps {
  nodes: RoadNode[];
  edges: NetworkEdge[];
  incidents: PublicIncident[];
  highlightedRoute?: RouteOption | null;
  heightClass?: string;
  showControls?: boolean;
}

function congestionHex(c: number): number {
  if (c >= 0.7) return 0xef4444; // Neon red
  if (c >= 0.48) return 0xf59e0b; // Neon orange/amber
  return 0x10b981; // Neon green
}

function severityHex(sev: string): number {
  if (sev === 'critical') return 0xff2a55;
  if (sev === 'high') return 0xf97316;
  if (sev === 'medium') return 0xfacc15;
  return 0x38bdf8;
}

const CAMERA_PRESETS: Array<{
  id: string;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
}> = [
  { id: 'overview', label: 'City Overview', pos: [0, 48, 56], target: [0, 0, 4] },
  { id: 'powai', label: 'IITB / Powai', pos: [30, 22, -6], target: [14, 0, -20] },
  { id: 'bkc', label: 'BKC Hub', pos: [18, 22, 24], target: [-2, 0, 4] },
  { id: 'sealink', label: 'Sea Link & South', pos: [-40, 20, 38], target: [-14, 0, 22] },
];

export function CityScene3D({
  nodes,
  edges,
  incidents,
  highlightedRoute,
  heightClass = 'h-[460px]',
  showControls = true,
}: CityScene3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const autoRotateRef = useRef(true);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  const jumpToPreset = (preset: (typeof CAMERA_PRESETS)[number]) => {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.set(...preset.pos);
    controlsRef.current.target.set(...preset.target);
    controlsRef.current.update();
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 460;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050816);
    scene.fog = new THREE.FogExp2(0x050816, 0.0085);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 280);
    camera.position.set(0, 48, 56);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.minDistance = 16;
    controls.maxDistance = 120;
    controls.target.set(0, 0, 4);
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 0.45;
    controlsRef.current = controls;

    // Lighting
    const ambient = new THREE.AmbientLight(0x4b6cb7, 1.15);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0x00f0ff, 1.35);
    keyLight.position.set(30, 60, 25);
    scene.add(keyLight);

    const accentLight = new THREE.PointLight(0xa855f7, 2.2, 110);
    accentLight.position.set(-28, 25, -18);
    scene.add(accentLight);

    // Ground plane & futuristic cyber grid
    const groundGeo = new THREE.PlaneGeometry(180, 180);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x070d20,
      roughness: 0.9,
      metalness: 0.15,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.1;
    scene.add(ground);

    const gridHelper = new THREE.GridHelper(130, 44, 0x0ea5e9, 0x132245);
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);

    // Coastal water sheen on the west side (Arabian Sea)
    const seaGeo = new THREE.PlaneGeometry(55, 130);
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x071e3d,
      emissive: 0x04142b,
      roughness: 0.25,
      metalness: 0.7,
      transparent: true,
      opacity: 0.85,
    });
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(-48, -0.02, 5);
    scene.add(sea);

    // Build lookup for nodes
    const nodeMap = new Map<string, RoadNode>(nodes.map((n) => [n.id, n]));

    // Procedural 3D Smart City Buildings (deterministic layout avoiding road intersections)
    const buildingGroup = new THREE.Group();
    const buildingMatDark = new THREE.MeshStandardMaterial({
      color: 0x0f1c3f,
      emissive: 0x08132e,
      roughness: 0.45,
      metalness: 0.55,
      transparent: true,
      opacity: 0.88,
    });
    const edgeMatCyan = new THREE.LineBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.22,
    });
    const edgeMatPurple = new THREE.LineBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.22,
    });

    let seed = 42;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 120; i++) {
      const bx = -26 + rand() * 60;
      const bz = -32 + rand() * 72;
      // Avoid placing buildings right on top of road nodes
      let tooClose = false;
      for (const n of nodes) {
        const dx = bx - n.scenePos[0];
        const dz = bz - n.scenePos[1];
        if (dx * dx + dz * dz < 14) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const w = 1.4 + rand() * 2.4;
      const d = 1.4 + rand() * 2.4;
      // Taller towers near BKC / Lower Parel / Powai
      const distCenter = Math.hypot(bx + 4, bz - 10);
      const h = (distCenter < 22 ? 4.5 : 2.0) + rand() * (distCenter < 22 ? 10 : 5.5);

      const boxGeo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(boxGeo, buildingMatDark);
      mesh.position.set(bx, h / 2, bz);
      buildingGroup.add(mesh);

      const edgesGeo = new THREE.EdgesGeometry(boxGeo);
      const line = new THREE.LineSegments(
        edgesGeo,
        i % 3 === 0 ? edgeMatPurple : edgeMatCyan
      );
      line.position.copy(mesh.position);
      buildingGroup.add(line);
    }
    scene.add(buildingGroup);

    // Road network glowing tubes + animated traffic flow particles
    interface TrafficParticle {
      mesh: THREE.Mesh;
      from: THREE.Vector3;
      to: THREE.Vector3;
      t: number;
      speed: number;
    }

    const particles: TrafficParticle[] = [];
    const particleGeo = new THREE.SphereGeometry(0.26, 8, 8);

    const highlightedEdgeSet = new Set(highlightedRoute?.edgeIds ?? []);

    for (const edge of edges) {
      const fromNode = nodeMap.get(edge.from);
      const toNode = nodeMap.get(edge.to);
      if (!fromNode || !toNode) continue;

      const p1 = new THREE.Vector3(fromNode.scenePos[0], 0.25, fromNode.scenePos[1]);
      const p2 = new THREE.Vector3(toNode.scenePos[0], 0.25, toNode.scenePos[1]);
      const mid = p1.clone().add(p2).multiplyScalar(0.5);
      // Slight elevation for sea link / flyovers
      if (edge.id === 'sea_link' || edge.id === 'eastern_freeway') {
        mid.y = 1.6;
      }

      const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
      const isHighlighted = highlightedEdgeSet.has(edge.id);
      const color = isHighlighted ? 0x00f0ff : congestionHex(edge.effectiveCongestion);

      const tubeGeo = new THREE.TubeGeometry(curve, 16, isHighlighted ? 0.34 : 0.18, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: isHighlighted ? 1.5 : 0.75,
        roughness: 0.3,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      scene.add(tube);

      // Animated traffic flow particles along each corridor
      const count = isHighlighted ? 4 : 2;
      const flowSpeed = Math.max(0.06, 0.34 * (1 - edge.effectiveCongestion * 0.78));
      const pMat = new THREE.MeshBasicMaterial({
        color: isHighlighted ? 0xffffff : color,
      });

      for (let k = 0; k < count; k++) {
        const pm = new THREE.Mesh(particleGeo, pMat);
        scene.add(pm);
        particles.push({
          mesh: pm,
          from: k % 2 === 0 ? p1 : p2,
          to: k % 2 === 0 ? p2 : p1,
          t: k / count,
          speed: flowSpeed,
        });
      }
    }

    // Elevated glowing ribbon for highlighted route
    if (highlightedRoute && highlightedRoute.scenePoints.length >= 2) {
      const routePts = highlightedRoute.scenePoints.map(
        ([x, z]) => new THREE.Vector3(x, 1.35, z)
      );
      const routeCurve = new THREE.CatmullRomCurve3(routePts);
      const routeGeo = new THREE.TubeGeometry(routeCurve, 48, 0.28, 10, false);
      const routeMat = new THREE.MeshStandardMaterial({
        color: 0x00f0ff,
        emissive: 0x00f0ff,
        emissiveIntensity: 1.8,
        transparent: true,
        opacity: 0.9,
      });
      scene.add(new THREE.Mesh(routeGeo, routeMat));
    }

    // Junction Hub Nodes
    const nodeGeo = new THREE.CylinderGeometry(0.65, 0.85, 0.4, 16);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
    });
    for (const node of nodes) {
      const m = new THREE.Mesh(nodeGeo, nodeMat);
      m.position.set(node.scenePos[0], 0.25, node.scenePos[1]);
      scene.add(m);
    }

    // Pulsing 3D Incident Beacons
    interface PulseRing {
      mesh: THREE.Mesh;
      phase: number;
    }
    const pulseRings: PulseRing[] = [];
    const activeIncidents = incidents.filter((i) => i.status === 'active');

    for (let idx = 0; idx < activeIncidents.length; idx++) {
      const inc = activeIncidents[idx];
      const edge = edges.find((e) => e.id === inc.roadSegmentId);
      if (!edge) continue;
      const n1 = nodeMap.get(edge.from);
      const n2 = nodeMap.get(edge.to);
      if (!n1 || !n2) continue;

      // Slight deterministic offset if multiple incidents share an edge
      const jitter = ((idx % 3) - 1) * 0.9;
      const ix = (n1.scenePos[0] + n2.scenePos[0]) / 2 + jitter;
      const iz = (n1.scenePos[1] + n2.scenePos[1]) / 2 - jitter;
      const color = severityHex(inc.severity);

      // Vertical beacon pillar
      const beamHeight = inc.severity === 'critical' ? 7.5 : inc.severity === 'high' ? 5.5 : 3.8;
      const beamGeo = new THREE.CylinderGeometry(0.14, 0.35, beamHeight, 12);
      const beamMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.82,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(ix, beamHeight / 2 + 0.3, iz);
      scene.add(beam);

      // Glowing sphere crown
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 12, 12),
        new THREE.MeshBasicMaterial({ color })
      );
      crown.position.set(ix, beamHeight + 0.5, iz);
      scene.add(crown);

      // Expanding shockwave ring on the ground
      const ringGeo = new THREE.RingGeometry(0.8, 1.15, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(ix, 0.45, iz);
      scene.add(ring);
      pulseRings.push({ mesh: ring, phase: idx * 0.7 });
    }

    // Animation loop
    let frameId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      for (const p of particles) {
        p.t = (p.t + dt * p.speed) % 1;
        p.mesh.position.lerpVectors(p.from, p.to, p.t);
        p.mesh.position.y = 0.52;
      }

      for (const r of pulseRings) {
        const cycle = (elapsed * 0.9 + r.phase) % 1;
        const scale = 1 + cycle * 2.6;
        r.mesh.scale.set(scale, scale, 1);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - cycle) * 0.8;
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      renderer.dispose();
    };
  }, [nodes, edges, incidents, highlightedRoute]);

  return (
    <div className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-cyan-500/25 bg-[#050816]`}>
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top-Left HUD Badge */}
      <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
        <div className="glass-panel rounded-xl px-3 py-1.5 text-xs flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          <span className="font-semibold text-cyan-200">3D Smart City Twin</span>
          <span className="text-slate-400 hidden sm:inline">• Mumbai Corridors (Simulated)</span>
        </div>
      </div>

      {/* Top-Right Camera Presets */}
      {showControls && (
        <div className="absolute top-3 right-3 flex flex-wrap items-center gap-1.5">
          {CAMERA_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => jumpToPreset(p)}
              className="glass-panel rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:text-cyan-300 hover:border-cyan-400/50 transition"
              title={`Focus camera on ${p.label}`}
            >
              <span className="inline-flex items-center gap-1">
                <Eye className="w-3 h-3 text-cyan-400" />
                {p.label}
              </span>
            </button>
          ))}
          <button
            onClick={() => setAutoRotate((v) => !v)}
            className="glass-panel rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-cyan-300 hover:border-cyan-400/60 transition"
            title="Toggle auto-orbit"
          >
            {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={() => jumpToPreset(CAMERA_PRESETS[0])}
            className="glass-panel rounded-lg px-2 py-1.5 text-[11px] text-slate-300 hover:text-cyan-300 transition"
            title="Reset camera"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Bottom Legend HUD */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
        <div className="glass-panel rounded-xl px-3 py-1.5 text-[11px] flex flex-wrap items-center gap-3 text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Free Flow
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Moderate
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Severe Jam
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" /> Selected Route
          </span>
        </div>

        <div className="glass-panel rounded-xl px-2.5 py-1 text-[11px] text-slate-400 hidden md:flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-cyan-400" />
          Drag to orbit • Scroll to zoom
        </div>
      </div>
    </div>
  );
}
