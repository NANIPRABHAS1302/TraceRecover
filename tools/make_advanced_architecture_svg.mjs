#!/usr/bin/env node
/**
 * Advanced Developer-Mode Animated Architecture SVG + Mermaid Generator
 * Zero dependencies · Pure CSS + SMIL (<animateMotion>) SVG (zero <script>, zero @import fonts)
 * GitHub README / camo.githubusercontent.com safe.
 *
 * Usage:
 *   node tools/make_advanced_architecture_svg.mjs [architecture.json] [outDir]
 */
import fs from "node:fs";
import path from "node:path";

const NODE_PALETTE = {
  start:    { fill: "#064E3B", stroke: "#10B981", pill: "#047857" },
  end:      { fill: "#064E3B", stroke: "#10B981", pill: "#047857" },
  process:  { fill: "#13203A", stroke: "#38BDF8", pill: "#0369A1" },
  decision: { fill: "#1E1B4B", stroke: "#818CF8", pill: "#4338CA" },
  data:     { fill: "#3B1F06", stroke: "#F59E0B", pill: "#B45309" },
  error:    { fill: "#3F0A0A", stroke: "#FF2A2A", pill: "#DC2626" },
  output:   { fill: "#042F2E", stroke: "#10B981", pill: "#059669" }
};

const EDGE_COLORS = {
  data:   "#38BDF8",
  alert:  "#FF2A2A",
  error:  "#FF2A2A",
  output: "#10B981"
};

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wrapText(text, maxChars = 22) {
  const words = String(text || "").split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = (cur + " " + w).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 2);
}

function computeSwimlaneLayout(spec) {
  const lanes = Array.isArray(spec.lanes) && spec.lanes.length
    ? spec.lanes
    : [
        { id: "client", title: "Client & Ingestion", accent: "#38BDF8" },
        { id: "api", title: "Orchestration & API", accent: "#818CF8" },
        { id: "compute", title: "ML / Compute Engine", accent: "#F59E0B" },
        { id: "output", title: "Explainability & Output", accent: "#10B981" }
      ];

  const nodes = spec.nodes || [];
  const edges = spec.edges || [];

  const laneBuckets = new Map(lanes.map((l) => [l.id, []]));
  nodes.forEach((n) => {
    const lid = laneBuckets.has(n.lane) ? n.lane : lanes[Math.min(lanes.length - 1, Math.max(0, Number(n.layer) || 0))].id;
    laneBuckets.get(lid).push(n);
  });

  const laneW = 248;
  const laneGap = 24;
  const padX = 24;
  const headerH = 74;
  const laneHeadH = 38;
  const nodeW = 216;
  const nodeH = 88;
  const rowGap = 26;
  const padLaneY = 22;
  const footerH = 44;

  const maxNodesInLane = Math.max(1, ...lanes.map((l) => laneBuckets.get(l.id).length));
  const laneBodyH = padLaneY * 2 + maxNodesInLane * nodeH + Math.max(0, maxNodesInLane - 1) * rowGap;
  const width = padX * 2 + lanes.length * laneW + Math.max(0, lanes.length - 1) * laneGap;
  const height = headerH + laneHeadH + laneBodyH + footerH;

  const laneRects = [];
  const posMap = new Map();

  lanes.forEach((lane, colIdx) => {
    const lx = padX + colIdx * (laneW + laneGap);
    const ly = headerH;
    laneRects.push({ ...lane, x: lx, y: ly, w: laneW, h: laneHeadH + laneBodyH, colIdx });

    const bucket = laneBuckets.get(lane.id);
    const totalNodesH = bucket.length * nodeH + Math.max(0, bucket.length - 1) * rowGap;
    const startY = ly + laneHeadH + (laneBodyH - totalNodesH) / 2;

    bucket.forEach((node, rowIdx) => {
      const cx = lx + laneW / 2;
      const cy = startY + rowIdx * (nodeH + rowGap) + nodeH / 2;
      posMap.set(node.id, {
        ...node,
        x: cx,
        y: cy,
        w: nodeW,
        h: nodeH,
        colIdx,
        rowIdx
      });
    });
  });

  const laidEdges = edges
    .map((edge, idx) => {
      const a = posMap.get(edge.from);
      const b = posMap.get(edge.to);
      if (!a || !b) return null;

      const kind = edge.kind || "data";
      const color = EDGE_COLORS[kind] || EDGE_COLORS.data;
      let d = "";
      let lx = (a.x + b.x) / 2;
      let ly = (a.y + b.y) / 2;

      if (a.colIdx === b.colIdx) {
        /* Same lane vertical flow */
        const dir = b.y > a.y ? 1 : -1;
        const sx = a.x;
        const sy = a.y + dir * (a.h / 2);
        const ex = b.x;
        const ey = b.y - dir * (b.h / 2);
        d = `M ${sx} ${sy} L ${ex} ${ey}`;
        lx = sx;
        ly = (sy + ey) / 2;
      } else if (b.colIdx > a.colIdx) {
        /* Left-to-right smooth orthogonal/curved transition across swimlanes */
        const sx = a.x + a.w / 2;
        const sy = a.y;
        const ex = b.x - b.w / 2;
        const ey = b.y;
        const spanX = ex - sx;
        const c1x = sx + spanX * 0.45;
        const c2x = ex - spanX * 0.45;
        if (Math.abs(sy - ey) < 4) {
          d = `M ${sx} ${sy} L ${ex} ${ey}`;
          lx = (sx + ex) / 2;
          ly = sy - 11;
        } else {
          d = `M ${sx} ${sy} C ${c1x.toFixed(1)} ${sy}, ${c2x.toFixed(1)} ${ey}, ${ex} ${ey}`;
          lx = (sx + ex) / 2;
          ly = (sy + ey) / 2 - 8;
        }
      } else {
        /* Feedback / reverse flow underneath lane */
        const sx = a.x;
        const sy = a.y + a.h / 2;
        const ex = b.x;
        const ey = b.y + b.h / 2;
        const dropY = Math.max(sy, ey) + 28;
        d = `M ${sx} ${sy} L ${sx} ${dropY} L ${ex} ${dropY} L ${ex} ${ey}`;
        lx = (sx + ex) / 2;
        ly = dropY - 8;
      }

      return { ...edge, idx, kind, color, d, lx, ly };
    })
    .filter(Boolean);

  return { width, height, laneRects, nodes: Array.from(posMap.values()), edges: laidEdges };
}

function buildAdvancedSvg(spec) {
  const L = computeSwimlaneLayout(spec);

  const lanesSvg = L.laneRects
    .map((lane) => {
      const accent = lane.accent || "#38BDF8";
      return `
    <g>
      <rect x="${lane.x}" y="${lane.y}" width="${lane.w}" height="${lane.h}" rx="12" fill="#161B22" fill-opacity="0.72" stroke="#30363D" stroke-width="1.1" stroke-dasharray="5 4"/>
      <rect x="${lane.x + 10}" y="${lane.y + 9}" width="${lane.w - 20}" height="24" rx="6" fill="#0D1117" stroke="${accent}" stroke-opacity="0.5" stroke-width="1"/>
      <circle cx="${lane.x + 22}" cy="${lane.y + 21}" r="3.5" fill="${accent}"/>
      <text x="${lane.x + 32}" y="${lane.y + 25}" class="lane-title">${esc(lane.title.toUpperCase())}</text>
    </g>`;
    })
    .join("");

  const edgesSvg = L.edges
    .map((e) => {
      const dur = (2.1 + (e.idx % 3) * 0.35).toFixed(2);
      const begin = (e.idx * 0.28).toFixed(2);
      const labelText = e.label || "";
      const pillW = Math.max(54, labelText.length * 6.4 + 14);
      const pill = labelText
        ? `<rect x="${(e.lx - pillW / 2).toFixed(1)}" y="${(e.ly - 10).toFixed(1)}" width="${pillW.toFixed(1)}" height="17" rx="8.5" fill="#0D1117" stroke="${e.color}" stroke-opacity="0.55" stroke-width="1"/>
      <text x="${e.lx.toFixed(1)}" y="${(e.ly + 2).toFixed(1)}" class="edge-pill" fill="${e.color}">${esc(labelText)}</text>`
        : "";
      const markerId = e.kind === "alert" || e.kind === "error" ? "arrowAlert" : e.kind === "output" ? "arrowOutput" : "arrowData";

      return `
    <g>
      <path d="${e.d}" fill="none" stroke="#263041" stroke-width="2.6" stroke-linecap="round" marker-end="url(#${markerId})"/>
      <path class="edge-flow" d="${e.d}" fill="none" stroke="${e.color}" stroke-width="2" stroke-dasharray="6 6" stroke-linecap="round"/>
      <circle r="4" fill="${e.color}" opacity="0.95">
        <animateMotion dur="${dur}s" begin="${begin}s" repeatCount="indefinite" path="${e.d}"/>
      </circle>
      ${pill}
    </g>`;
    })
    .join("");

  const nodesSvg = L.nodes
    .map((n, i) => {
      const pal = NODE_PALETTE[n.type] || NODE_PALETTE.process;
      const x = n.x - n.w / 2;
      const y = n.y - n.h / 2;
      const delay = (i * 0.45).toFixed(2);
      const lines = wrapText(n.label, 24);
      const titleY = lines.length === 2 ? y + 21 : y + 26;
      const titleSvg = lines
        .map((ln, idx) => `<tspan x="${n.x}" dy="${idx === 0 ? 0 : 13.5}">${esc(ln)}</tspan>`)
        .join("");

      const techStr = n.tech || n.type;
      const techW = Math.min(n.w - 20, Math.max(66, techStr.length * 6.3 + 16));
      const metricStr = n.metric || n.module || "";

      return `
    <g>
      <rect x="${x}" y="${y}" width="${n.w}" height="${n.h}" rx="11" fill="${pal.fill}" stroke="${pal.stroke}" stroke-width="1.7" class="node-card" style="animation-delay:${delay}s"/>
      <rect x="${x + 1}" y="${y + 1}" width="${n.w - 2}" height="3" rx="1.5" fill="${pal.stroke}" opacity="0.85"/>
      <text x="${n.x}" y="${titleY}" class="node-title">${titleSvg}</text>
      <rect x="${(n.x - techW / 2).toFixed(1)}" y="${y + 44}" width="${techW.toFixed(1)}" height="18" rx="9" fill="#0D1117" stroke="${pal.stroke}" stroke-opacity="0.65" stroke-width="1"/>
      <text x="${n.x}" y="${y + 56.5}" class="node-tech">${esc(techStr)}</text>
      ${metricStr ? `<text x="${n.x}" y="${y + 77}" class="node-metric">${esc(metricStr)}</text>` : ""}
    </g>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${L.width}" height="${L.height}" viewBox="0 0 ${L.width} ${L.height}" role="img" aria-labelledby="advArchTitle advArchDesc">
  <title id="advArchTitle">${esc(spec.title || "Advanced System Architecture")}</title>
  <desc id="advArchDesc">${esc(spec.subtitle || "Swimlane architecture diagram depicting ingestion, compute, explainability, and alert flows.")}</desc>
  <defs>
    <linearGradient id="topBar" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#FF2A2A"/>
      <stop offset="45%" stop-color="#38BDF8"/>
      <stop offset="100%" stop-color="#10B981"/>
    </linearGradient>
    <marker id="arrowData" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#38BDF8"/>
    </marker>
    <marker id="arrowAlert" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#FF2A2A"/>
    </marker>
    <marker id="arrowOutput" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#10B981"/>
    </marker>
    <style>
      .title { font: 800 17px 'Segoe UI', system-ui, -apple-system, sans-serif; fill: #F8FAFC; letter-spacing: 0.4px; }
      .sub { font: 500 11.5px 'Fira Code', 'Consolas', monospace; fill: #94A3B8; }
      .lane-title { font: 700 10px 'Fira Code', 'Consolas', monospace; fill: #E2E8F0; letter-spacing: 0.9px; }
      .node-title { font: 700 11.5px 'Segoe UI', system-ui, sans-serif; fill: #F8FAFC; text-anchor: middle; }
      .node-tech { font: 700 9.5px 'Fira Code', 'Consolas', monospace; fill: #E2E8F0; text-anchor: middle; }
      .node-metric { font: 500 9.5px 'Fira Code', 'Consolas', monospace; fill: #94A3B8; text-anchor: middle; }
      .edge-pill { font: 700 9px 'Fira Code', 'Consolas', monospace; text-anchor: middle; }
      .legend { font: 600 10px 'Fira Code', 'Consolas', monospace; fill: #94A3B8; }
      .edge-flow { animation: flowDash 1.4s linear infinite; }
      .node-card { animation: cardPulse 4.6s ease-in-out infinite; }
      @keyframes flowDash { from { stroke-dashoffset: 24; } to { stroke-dashoffset: 0; } }
      @keyframes cardPulse { 0%, 100% { stroke-opacity: 0.72; } 50% { stroke-opacity: 1; } }
      @media (prefers-reduced-motion: reduce) { .edge-flow, .node-card { animation: none; } }
    </style>
  </defs>

  <rect x="1" y="1" width="${L.width - 2}" height="${L.height - 2}" rx="16" fill="#0D1117" stroke="#30363D" stroke-width="1.5"/>
  <rect x="1" y="1" width="${L.width - 2}" height="4" rx="2" fill="url(#topBar)"/>

  <!-- Header -->
  <text x="24" y="33" class="title">${esc(spec.title || "System Architecture")}</text>
  <text x="24" y="53" class="sub">${esc(spec.subtitle || "")}</text>

  <!-- Swimlanes, Nodes, Animated Edges -->
  ${lanesSvg}
  ${edgesSvg}
  ${nodesSvg}

  <!-- Legend Footer -->
  <circle cx="28" cy="${L.height - 20}" r="4" fill="#38BDF8"/>
  <text x="38" y="${L.height - 16}" class="legend">Data Flow</text>
  <circle cx="122" cy="${L.height - 20}" r="4" fill="#FF2A2A"/>
  <text x="132" y="${L.height - 16}" class="legend">Risk / Alert Branch</text>
  <circle cx="272" cy="${L.height - 20}" r="4" fill="#10B981"/>
  <text x="282" y="${L.height - 16}" class="legend">Verified Output</text>
  <text x="${L.width - 24}" y="${L.height - 16}" text-anchor="end" class="legend">Pure CSS/SMIL SVG · Auto-generated from architecture.json</text>
</svg>
`;
}

function buildAdvancedMermaid(spec) {
  const lanes = Array.isArray(spec.lanes) ? spec.lanes : [];
  const nodes = spec.nodes || [];
  const edges = spec.edges || [];
  const lines = ["flowchart LR"];

  if (lanes.length) {
    lanes.forEach((lane) => {
      const bucket = nodes.filter((n) => n.lane === lane.id);
      if (!bucket.length) return;
      lines.push(`  subgraph ${lane.id}["${String(lane.title).replace(/"/g, "'")}"]`);
      bucket.forEach((n) => {
        const lbl = `${n.label}${n.tech ? `<br/>[${n.tech}]` : ""}${n.metric ? `<br/>${n.metric}` : ""}`.replace(/"/g, "'");
        if (n.type === "decision") lines.push(`    ${n.id}{"${lbl}"}`);
        else if (n.type === "data" || n.type === "output") lines.push(`    ${n.id}[("${lbl}")]`);
        else lines.push(`    ${n.id}["${lbl}"]`);
      });
      lines.push("  end");
    });
  } else {
    nodes.forEach((n) => {
      lines.push(`  ${n.id}["${String(n.label).replace(/"/g, "'")}"]`);
    });
  }

  edges.forEach((e) => {
    const arrow = e.kind === "alert" || e.kind === "error" ? "-.->" : "-->";
    const lbl = e.label ? `|"${String(e.label).replace(/"/g, "'")}"|` : "";
    lines.push(`  ${e.from} ${arrow}${lbl} ${e.to}`);
  });

  lines.push("  classDef data fill:#3B1F06,stroke:#F59E0B,color:#F8FAFC;");
  lines.push("  classDef process fill:#13203A,stroke:#38BDF8,color:#F8FAFC;");
  lines.push("  classDef decision fill:#1E1B4B,stroke:#818CF8,color:#F8FAFC;");
  lines.push("  classDef error fill:#3F0A0A,stroke:#FF2A2A,color:#F8FAFC;");
  lines.push("  classDef output fill:#042F2E,stroke:#10B981,color:#F8FAFC;");
  lines.push("  classDef start fill:#064E3B,stroke:#10B981,color:#F8FAFC;");

  nodes.forEach((n) => {
    const cls = NODE_PALETTE[n.type] ? (n.type === "end" ? "start" : n.type) : "process";
    lines.push(`  class ${n.id} ${cls};`);
  });

  return lines.join("\n") + "\n";
}

function main() {
  const inputPath = process.argv[2] || "architecture.json";
  const outDir = process.argv[3] || "docs";
  const spec = JSON.parse(fs.readFileSync(inputPath, "utf8"));
  fs.mkdirSync(outDir, { recursive: true });
  const svgPath = path.join(outDir, "architecture.svg");
  const mmdPath = path.join(outDir, "architecture.mmd");
  fs.writeFileSync(svgPath, buildAdvancedSvg(spec), "utf8");
  fs.writeFileSync(mmdPath, buildAdvancedMermaid(spec), "utf8");
  console.log(`Generated ${svgPath} and ${mmdPath}`);
}

main();
