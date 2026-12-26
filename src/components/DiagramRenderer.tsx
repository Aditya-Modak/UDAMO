import { Download, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import type { DiagramNode, DiagramSpec } from '../types/udamo';
import { sanitizeFilename } from '../utils/fileHelpers';

interface PositionedNode {
  node: DiagramNode;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface LayoutResult {
  width: number;
  height: number;
  nodes: PositionedNode[];
  map: Map<string, PositionedNode>;
}

function wrapText(text: string, maxCharsPerLine: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  if (lines.length <= 3) return lines;
  const trimmed = lines.slice(0, 3);
  const last = trimmed[2];
  trimmed[2] = last.length >= 2 ? `${last.slice(0, Math.max(1, maxCharsPerLine - 1))}…` : `${last}…`;
  return trimmed;
}

function computeLayout(spec: DiagramSpec): LayoutResult {
  const nodes = spec.nodes;
  const map = new Map<string, PositionedNode>();

  if (nodes.length === 0) {
    return { width: 640, height: 220, nodes: [], map };
  }

  if (spec.type === 'mindmap') {
    const root = nodes[0];
    const children = nodes.slice(1);
    const width = 920;
    const height = 580;
    const cx = width / 2;
    const cy = height / 2;

    const rootPos: PositionedNode = {
      node: root,
      x: cx - 105,
      y: cy - 42,
      w: 210,
      h: 84,
    };
    const placed: PositionedNode[] = [rootPos];
    map.set(root.id, rootPos);

    const radiusX = 310;
    const radiusY = 200;
    children.forEach((child, index) => {
      const angle = (index / Math.max(1, children.length)) * Math.PI * 2 - Math.PI / 2;
      const nx = cx + Math.cos(angle) * radiusX - 92;
      const ny = cy + Math.sin(angle) * radiusY - 34;
      const p: PositionedNode = {
        node: child,
        x: Math.max(24, Math.min(width - 208, nx)),
        y: Math.max(24, Math.min(height - 92, ny)),
        w: 184,
        h: 68,
      };
      placed.push(p);
      map.set(child.id, p);
    });

    return { width, height, nodes: placed, map };
  }

  if (spec.type === 'timeline') {
    const stepW = 190;
    const gap = 46;
    const totalW = Math.max(820, nodes.length * (stepW + gap) + 80);
    const height = 340;
    const axisY = height / 2;
    const placed: PositionedNode[] = nodes.map((node, index) => {
      const x = 48 + index * (stepW + gap);
      const isTop = index % 2 === 0;
      const y = isTop ? axisY - 122 : axisY + 46;
      const p: PositionedNode = { node, x, y, w: stepW, h: 76 };
      map.set(node.id, p);
      return p;
    });
    return { width: totalW, height, nodes: placed, map };
  }

  // Flowchart / Algorithm: balanced vertical flow with crisp 2-column wrapping if > 5 nodes
  if (nodes.length <= 5) {
    const nodeW = 300;
    const nodeH = 74;
    const gapY = 48;
    const width = 640;
    const height = nodes.length * nodeH + (nodes.length - 1) * gapY + 80;
    const placed: PositionedNode[] = nodes.map((node, idx) => {
      const p: PositionedNode = {
        node,
        x: (width - nodeW) / 2,
        y: 40 + idx * (nodeH + gapY),
        w: nodeW,
        h: nodeH,
      };
      map.set(node.id, p);
      return p;
    });
    return { width, height, nodes: placed, map };
  }

  const cols = 2;
  const nodeW = 260;
  const nodeH = 76;
  const gapX = 110;
  const gapY = 58;
  const rows = Math.ceil(nodes.length / cols);
  const width = cols * nodeW + (cols - 1) * gapX + 120;
  const height = rows * nodeH + (rows - 1) * gapY + 90;

  const placed: PositionedNode[] = nodes.map((node, idx) => {
    const row = Math.floor(idx / cols);
    const colInRow = idx % cols;
    // Snake flow so sequential arrows travel naturally left->right then down then right->left
    const col = row % 2 === 1 ? cols - 1 - colInRow : colInRow;
    const p: PositionedNode = {
      node,
      x: 60 + col * (nodeW + gapX),
      y: 45 + row * (nodeH + gapY),
      w: nodeW,
      h: nodeH,
    };
    map.set(node.id, p);
    return p;
  });

  return { width, height, nodes: placed, map };
}

function getNodeColors(kind: DiagramNode['kind'], selected: boolean): {
  fill: string;
  stroke: string;
  text: string;
} {
  if (selected) {
    return {
      fill: 'var(--ud-primary)',
      stroke: 'var(--ud-primary)',
      text: 'var(--ud-primary-fg)',
    };
  }
  if (kind === 'start' || kind === 'concept') {
    return {
      fill: 'var(--ud-highlight)',
      stroke: 'var(--ud-primary)',
      text: 'var(--ud-highlight-fg)',
    };
  }
  if (kind === 'outcome') {
    return {
      fill: 'var(--ud-gold-bg)',
      stroke: 'var(--ud-gold)',
      text: 'var(--ud-text)',
    };
  }
  return {
    fill: 'var(--ud-surface)',
    stroke: 'var(--ud-border-strong)',
    text: 'var(--ud-text)',
  };
}

interface DiagramRendererProps {
  spec: DiagramSpec;
  selectedNodeId: string | null;
  onSelectNode: (node: DiagramNode) => void;
}

export function DiagramRenderer({
  spec,
  selectedNodeId,
  onSelectNode,
}: DiagramRendererProps) {
  const [zoom, setZoom] = useState(1);
  const svgRef = useRef<SVGSVGElement>(null);
  const rawMarkerId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const arrowMarkerId = `ud-arrow-${rawMarkerId}`;
  const layout = useMemo(() => computeLayout(spec), [spec]);

  const handleDownloadSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    // Resolve CSS custom properties into inline values so downloaded SVG looks great standalone
    const styles = getComputedStyle(document.documentElement);
    const vars = [
      '--ud-bg',
      '--ud-surface',
      '--ud-primary',
      '--ud-primary-fg',
      '--ud-highlight',
      '--ud-highlight-fg',
      '--ud-text',
      '--ud-text-muted',
      '--ud-olive',
      '--ud-gold',
      '--ud-gold-bg',
      '--ud-border',
      '--ud-border-strong',
    ];
    let serialized = new XMLSerializer().serializeToString(clone);
    for (const v of vars) {
      const value = styles.getPropertyValue(v).trim();
      if (value) {
        serialized = serialized.split(`var(${v})`).join(value);
      }
    }
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${sanitizeFilename(spec.title)}.svg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--ud-text-muted)]">
          Click any node to inspect its explanation and why it matters.
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out diagram"
            className="ud-btn-secondary p-2 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="text-xs font-mono tabular-nums text-[var(--ud-text-muted)] w-11 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in diagram"
            className="ud-btn-secondary p-2 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Reset diagram zoom"
            className="ud-btn-secondary p-2 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="ud-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export SVG</span>
          </button>
        </div>
      </div>

      <div className="overflow-auto rounded-[var(--ud-radius)] border border-[var(--ud-border)] bg-[var(--ud-surface-muted)] p-4 ud-scrollbar">
        <div
          style={{
            width: `${Math.round(layout.width * zoom)}px`,
            minWidth: '100%',
            margin: '0 auto',
          }}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            width="100%"
            role="img"
            aria-label={`${spec.title} ${spec.type} diagram`}
            className="block font-sans"
          >
            <defs>
              <marker
                id={arrowMarkerId}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--ud-olive)" />
              </marker>
            </defs>

            {/* Timeline central spine */}
            {spec.type === 'timeline' && (
              <line
                x1="28"
                y1={layout.height / 2}
                x2={layout.width - 28}
                y2={layout.height / 2}
                stroke="var(--ud-border-strong)"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            )}

            {/* Edges */}
            {spec.type !== 'timeline' &&
              spec.edges.map((edge, idx) => {
                const from = layout.map.get(edge.from);
                const to = layout.map.get(edge.to);
                if (!from || !to) return null;

                const fx = from.x + from.w / 2;
                const fy = from.y + from.h / 2;
                const tx = to.x + to.w / 2;
                const ty = to.y + to.h / 2;

                let x1 = fx;
                let y1 = fy;
                let x2 = tx;
                let y2 = ty;

                if (spec.type !== 'mindmap') {
                  if (Math.abs(ty - fy) >= Math.abs(tx - fx)) {
                    y1 = ty > fy ? from.y + from.h : from.y;
                    y2 = ty > fy ? to.y - 3 : to.y + to.h + 3;
                  } else {
                    x1 = tx > fx ? from.x + from.w : from.x;
                    x2 = tx > fx ? to.x - 3 : to.x + to.w + 3;
                  }
                } else {
                  const dx = tx - fx;
                  const dy = ty - fy;
                  const dist = Math.hypot(dx, dy) || 1;
                  x1 = fx + (dx / dist) * 60;
                  y1 = fy + (dy / dist) * 34;
                  x2 = tx - (dx / dist) * 60;
                  y2 = ty - (dy / dist) * 28;
                }

                const midX = (x1 + x2) / 2;
                const midY = (y1 + y2) / 2;

                return (
                  <g key={`${edge.from}-${edge.to}-${idx}`}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="var(--ud-olive)"
                      strokeWidth="1.75"
                      markerEnd={spec.type === 'mindmap' ? undefined : `url(#${arrowMarkerId})`}
                    />
                    {edge.label && (() => {
                      const labelText =
                        edge.label.length > 22
                          ? `${edge.label.slice(0, 21)}…`
                          : edge.label;
                      const boxW = Math.max(48, Math.round(labelText.length * 6.6 + 16));
                      return (
                        <g>
                          <rect
                            x={midX - boxW / 2}
                            y={midY - 10}
                            width={boxW}
                            height={20}
                            rx={6}
                            fill="var(--ud-surface)"
                            stroke="var(--ud-border)"
                          />
                          <text
                            x={midX}
                            y={midY + 4}
                            textAnchor="middle"
                            fontSize="10.5"
                            fill="var(--ud-text-muted)"
                            fontWeight="600"
                          >
                            {labelText}
                          </text>
                        </g>
                      );
                    })()}
                  </g>
                );
              })}

            {/* Timeline connectors */}
            {spec.type === 'timeline' &&
              layout.nodes.map((p, idx) => {
                const axisY = layout.height / 2;
                const cx = p.x + p.w / 2;
                const isTop = idx % 2 === 0;
                return (
                  <g key={`tl-conn-${p.node.id}`}>
                    <line
                      x1={cx}
                      y1={isTop ? p.y + p.h : p.y}
                      x2={cx}
                      y2={axisY}
                      stroke="var(--ud-olive)"
                      strokeWidth="1.5"
                    />
                    <circle
                      cx={cx}
                      cy={axisY}
                      r="6"
                      fill={selectedNodeId === p.node.id ? 'var(--ud-gold)' : 'var(--ud-primary)'}
                    />
                  </g>
                );
              })}

            {/* Nodes */}
            {layout.nodes.map((p, idx) => {
              const isSelected = selectedNodeId === p.node.id;
              const colors = getNodeColors(p.node.kind, isSelected);
              const lines = wrapText(p.node.label, Math.floor(p.w / 8.8));
              const lineHeight = 16;
              const startTextY =
                p.y + p.h / 2 - ((lines.length - 1) * lineHeight) / 2 + 5;

              return (
                <g
                  key={p.node.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect node ${idx + 1}: ${p.node.label}`}
                  onClick={() => onSelectNode(p.node)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectNode(p.node);
                    }
                  }}
                  style={{ cursor: 'pointer', outline: 'none' }}
                >
                  <rect
                    x={p.x}
                    y={p.y}
                    width={p.w}
                    height={p.h}
                    rx={p.node.kind === 'decision' ? 16 : 10}
                    fill={colors.fill}
                    stroke={colors.stroke}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                  />
                  <text
                    x={p.x + 12}
                    y={p.y + 16}
                    fontSize="10"
                    fontWeight="600"
                    fill={isSelected ? 'var(--ud-primary-fg)' : 'var(--ud-text-muted)'}
                    opacity={isSelected ? 0.85 : 1}
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </text>
                  {lines.map((line, li) => (
                    <text
                      key={li}
                      x={p.x + p.w / 2}
                      y={startTextY + li * lineHeight}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight="600"
                      fill={colors.text}
                    >
                      {line}
                    </text>
                  ))}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
