/** Titik: x, y, jari-jari, dan apakah berwarna oranye. Hanya hiasan. */
const nodes: readonly (readonly [number, number, number, boolean?])[] = [
  [315, 42, 3],
  [424, 67, 7],
  [588, 84, 8, true],
  [466, 137, 4],
  [610, 189, 7, true],
  [530, 214, 3],
  [568, 318, 3],
  [672, 250, 2],
  [500, 0, 2],
  [672, 20, 2],
  [0, 500, 2],
  [62, 565, 6, true],
  [85, 671, 8],
  [0, 628, 2],
  [0, 742, 2],
  [200, 620, 4],
  [249, 693, 6],
  [345, 716, 3, true],
  [150, 756, 2],
  [300, 756, 2],
];
/** Pasangan nomor titik di atas. */
const links: readonly (readonly [number, number])[] = [
  [0, 1],
  [0, 3],
  [1, 2],
  [1, 3],
  [1, 8],
  [8, 2],
  [2, 9],
  [2, 4],
  [2, 5],
  [3, 5],
  [4, 5],
  [4, 7],
  [4, 6],
  [5, 6],
  [6, 7],
  [10, 11],
  [11, 12],
  [11, 15],
  [12, 13],
  [12, 14],
  [12, 15],
  [12, 16],
  [12, 18],
  [15, 16],
  [16, 17],
  [16, 18],
  [17, 19],
];
const GLOW_FROM = 6;

/** Jaringan titik dan garis di latar panel gelap. */
export function NetworkPattern() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 672 756"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 -z-10 size-full"
    >
      <g className="stroke-chart-3" strokeOpacity={0.22}>
        {links.map(([from, to]) => {
          const [a, b] = [nodes[from], nodes[to]];
          return a && b ? (
            <line key={`${from}-${to}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
          ) : null;
        })}
      </g>
      {nodes.map(([x, y, radius, warm]) => (
        <g key={`${x}-${y}`} className={warm ? "fill-chart-5" : "fill-chart-3"}>
          {radius >= GLOW_FROM && (
            <>
              <circle cx={x} cy={y} r={radius * 3} fillOpacity={0.08} />
              <circle cx={x} cy={y} r={radius * 1.8} fillOpacity={0.16} />
            </>
          )}
          <circle cx={x} cy={y} r={radius} fillOpacity={radius >= GLOW_FROM ? 0.85 : 0.4} />
        </g>
      ))}
    </svg>
  );
}
