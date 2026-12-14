// Draw original voxel artwork in isometric projection. Each face has a
// repeatable tile pattern so the illustration stays sharp at any scale.
type Colors = [string, string, string];
const grass: Colors = ["#9be561", "#60b447", "#34804c"];
const leaf: Colors = ["#7bd654", "#3aa357", "#206c48"];
const sun: Colors = ["#abed68", "#61ba44", "#338451"];
const soil: Colors = ["#ab7749", "#905736", "#5e3c31"];
const rock: Colors = ["#b9c1bc", "#758387", "#455158"];
const bark: Colors = ["#ad7641", "#855232", "#503429"];
function Cube({
  x,
  y,
  w,
  h,
  p,
  tiles = 1,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  p: Colors;
  tiles?: number;
}) {
  const n = w / tiles;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d={`M0 0l${w} ${w / 2} -${w} ${w / 2} -${w} -${w / 2}Z`}
        fill={p[0]}
      />
      <path d={`M0 ${w}l-${w} -${w / 2}v${h}l${w} ${w / 2}Z`} fill={p[1]} />
      <path d={`M0 ${w}l${w} -${w / 2}v${h}l-${w} ${w / 2}Z`} fill={p[2]} />
      {tiles > 1 &&
        [0, 1, 2].map((face) => (
          <g
            key={face}
            transform={
              [
                "matrix(1 .5 -1 .5 0 0)",
                "matrix(1 .5 0 1 " + -w + " " + w / 2 + ")",
                "matrix(1 -.5 0 1 0 " + w + ")",
              ][face]
            }
          >
            {Array.from(
              { length: tiles * (face ? Math.floor(h / n) : tiles) },
              (_, i) => {
                const a = Math.sin(i * 43 + face + x + y) * 31;
                return Math.abs(a) > 25 ? (
                  <rect
                    key={i}
                    x={(i % tiles) * n}
                    y={Math.floor(i / tiles) * n}
                    width={n}
                    height={n}
                    fill={a > 0 ? "#f4ffb7" : "#122433"}
                    opacity={a > 0 ? 0.18 : 0.17}
                  />
                ) : null;
              },
            )}
          </g>
        ))}
    </g>
  );
}
function Flower({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path fill="#328048" d="M-1 0v-11h2v6h3v2H1v3z" />
      <path fill={color} d="M-2-8v-2h-2v-3h2v-2h4v2h2v3H2v2z" />
      <path fill="#ffea78" d="M-1-13h2v3h-2z" />
    </g>
  );
}
export function Island() {
  return (
    <svg className="island" viewBox="0 0 270 160" aria-hidden="true">
      <ellipse cx="135" cy="146" rx="51" ry="6" fill="#081b17" opacity=".34" />
      <Cube x={135} y={74} w={49} h={21} p={rock} tiles={10} />
      <Cube x={135} y={56} w={59} h={25} p={soil} tiles={12} />
      <Cube x={135} y={47} w={59} h={13} p={grass} tiles={12} />
      <path d="M80 87l10 5v6l-10-5zm28 14 16 8v5l-16-8z" fill="#60b447" />
      <path d="M143 115l10-5v4l-10 5zm26-13 15-7v7l-15 7z" fill="#34804c" />
      <Cube x={152} y={51} w={18} h={15} p={grass} tiles={4} />
      <Cube x={121} y={42} w={9} h={34} p={bark} tiles={3} />
      <Cube x={121} y={16} w={31} h={21} p={leaf} tiles={7} />
      <Cube x={121} y={3} w={22} h={15} p={sun} tiles={5} />
      <Cube x={104} y={37} w={14} h={13} p={leaf} tiles={3} />
      <Cube x={147} y={28} w={13} h={15} p={grass} tiles={3} />
      <Cube x={164} y={72} w={10} h={9} p={rock} tiles={2} />
      <Cube x={154} y={83} w={6} h={6} p={rock} />
      <Flower x={139} y={93} color="#ff6256" />
      <Flower x={130} y={96} color="#fff8cb" />
      <Flower x={170} y={75} color="#ff755e" />
      <Flower x={104} y={81} color="#fff8cb" />
      <Cube x={57} y={77} w={11} h={10} p={soil} tiles={3} />
      <Cube x={57} y={73} w={11} h={5} p={grass} />
      <Cube x={213} y={45} w={8} h={8} p={grass} />
      <Cube x={202} y={104} w={6} h={6} p={rock} />
      {[
        [30, 62],
        [71, 34],
        [78, 117],
        [186, 26],
        [236, 86],
        [221, 121],
      ].map(([x, y], i) => (
        <path
          key={i}
          transform={`translate(${x} ${y}) scale(${i % 2 ? 1 : 0.65})`}
          d="M-1-5h2v4h4v2H1v4h-2V1h-4v-2h4Z"
          fill="#89eca3"
          opacity={i % 2 ? 0.92 : 0.55}
        />
      ))}
    </svg>
  );
}
