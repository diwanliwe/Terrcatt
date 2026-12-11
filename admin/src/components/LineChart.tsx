import { useEffect, useRef, useState } from 'react';
import { fmtDay, fmtInt } from '../format';

interface Props {
  series: { day: string; value: number }[];
  /** "participants", shown in the tooltip after the value. */
  unit: string;
  height?: number;
}

const PAD_LEFT = 40;
const PAD_BOTTOM = 28;
const PAD_TOP = 8;

/** Smallest "nice" step (1, 2, 5 × 10^n) giving about 4 gridlines. */
function niceMax(max: number): { top: number; step: number } {
  if (max <= 4) return { top: 4, step: 1 };
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  return { top: Math.ceil(max / step) * step, step };
}

export function LineChart({ series, unit, height = 260 }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(800);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const n = series.length;
  const { top, step } = niceMax(Math.max(0, ...series.map((p) => p.value)));
  const plotW = width - PAD_LEFT;
  const plotH = height - PAD_BOTTOM - PAD_TOP;
  const x = (i: number) => PAD_LEFT + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v: number) => PAD_TOP + (1 - v / top) * plotH;

  const line = series.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const area = n ? `${line} L${x(n - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z` : '';
  const ticks: number[] = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);

  // One date label per ~120px (5 on desktop), always including the first and the last day.
  const slots = Math.max(1, Math.min(4, Math.floor(plotW / 120)));
  const labelEvery = Math.max(1, Math.ceil((n - 1) / slots));
  const labels = series
    .map((p, i) => ({ i, day: p.day }))
    .filter(({ i }) => i === n - 1 || (i % labelEvery === 0 && n - 1 - i >= labelEvery / 2));

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left - PAD_LEFT;
    if (n === 0) return;
    const i = n === 1 ? 0 : Math.round((px / plotW) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };

  const hovered = hover !== null ? series[hover] : null;
  // The tooltip is positioned against the chart's padding box, 12px beside the
  // point (left of it near the right edge), so offset it by the svg's position.
  const insetX = svgRef.current?.getBoundingClientRect().left ?? 0;
  const boxRect = box.current?.getBoundingClientRect();
  const left0 = boxRect ? insetX - boxRect.left : 24;
  const top0 = boxRect && svgRef.current ? svgRef.current.getBoundingClientRect().top - boxRect.top : 24;
  const tipFlip = hover !== null && x(hover) > width - 160;

  return (
    <div className="chart" ref={box}>
      <svg
        ref={svgRef}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        role="img"
        aria-label={`Nouveaux ${unit} par jour`}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD_LEFT} x2={width} y1={y(v)} y2={y(v)} stroke="#F0F0F0" />
            <text className="axis-label" x={PAD_LEFT - 12} y={y(v) + 4} textAnchor="end">
              {fmtInt(v)}
            </text>
          </g>
        ))}
        <path d={area} fill="#6E4BC2" fillOpacity={0.08} />
        <path d={line} stroke="#6E4BC2" strokeWidth={2} fill="none" strokeLinejoin="round" />
        {labels.map(({ i, day }) => (
          <text
            key={day}
            className="axis-label"
            x={x(i)}
            y={height - 6}
            textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}
          >
            {fmtDay(day)}
          </text>
        ))}
        {hovered && hover !== null && (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={PAD_TOP} y2={y(0)} stroke="#E5E5E5" />
            <circle cx={x(hover)} cy={y(hovered.value)} r={4} fill="#fff" stroke="#6E4BC2" strokeWidth={2} />
          </>
        )}
      </svg>
      {hovered && hover !== null && (
        <div
          className="chart-tooltip"
          style={{
            left: tipFlip ? undefined : left0 + x(hover) + 12,
            right: tipFlip ? width - x(hover) + left0 + 12 : undefined,
            top: top0 + Math.max(0, y(hovered.value) - 56),
          }}
        >
          <span>{fmtDay(hovered.day)}</span>
          <span>
            {fmtInt(hovered.value)} {unit}
          </span>
        </div>
      )}
    </div>
  );
}
