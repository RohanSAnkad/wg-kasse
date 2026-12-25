import { initial } from './Avatar';

export interface Resident {
  id: string;
  name: string;
  color: string;
  /** Lights are on unless this flatmate owes money. */
  lit: boolean;
}

interface Props {
  residents: Resident[];
  facade?: string;
  /** Adds the neighbouring houses, the TV tower and the street. */
  street?: boolean;
}

const COLUMNS = 3;
const MAX_FLOORS = 4;
const FLOOR = 92;
const LEFT = 190;
const WIDTH = 280;
const GROUND_FLOOR = 112;
const ROOF = 62;

function Window({ x, y, resident }: { x: number; y: number; resident?: Resident }) {
  const state = resident ? (resident.lit ? 'lit' : 'dark') : 'shut';
  return (
    <g transform={`translate(${x} ${y})`} className={`window ${state}`}>
      <path d="M-5 -6 26 -16 57 -6z" className="trim" />
      <rect width="52" height="62" className="glass" />
      {resident ? (
        <>
          <g className="person">
            <path d="M7 62c0-17 8-24 19-24s19 7 19 24z" fill={resident.color} />
            <circle cx="26" cy="27" r="11" fill={resident.color} />
            <text x="26" y="58" textAnchor="middle">
              {initial(resident.name)}
            </text>
          </g>
          <path d="M0 0h13c0 22-4 34-13 42zM52 0H39c0 22 4 34 13 42z" className="curtain" />
        </>
      ) : (
        <path
          d="M26 0v62M5 10h16M5 20h16M5 30h16M5 40h16M5 50h16M31 10h16M31 20h16M31 30h16M31 40h16M31 50h16"
          className="slats"
        />
      )}
      <rect width="52" height="62" className="frame" />
      <rect x="-6" y="62" width="64" height="7" className="trim" />
    </g>
  );
}

function Street({ ground }: { ground: number }) {
  return (
    <>
      <g className="far">
        <path d={`M92 ${ground}V${ground - 330}h6V${ground}z`} />
        <circle cx="95" cy={ground - 268} r="17" />
        <path d={`M94 ${ground - 330}v-46h2v46z`} />
        <path
          d={`M-1600 ${ground}v-96h150v-34h120v58h170v-50h130v26h160v-62h120v80h180v-44h140v30h150v-56h110v148zM640 ${ground}v-150h130v44h150v-70h140v52h170v-32h150v60h400v96z`}
        />
      </g>
      <g className="near">
        <path d={`M34 ${ground}V${ground - 210}l18-26h122l16 26V${ground}z`} />
        <path d={`M470 ${ground}V${ground - 262}l20-30h118l18 30V${ground}z`} />
      </g>
      <g className="near-windows">
        {[0, 1, 2].flatMap((row) =>
          [0, 1, 2].map((col) => (
            <g key={`${row}-${col}`}>
              <rect
                x={54 + col * 44}
                y={ground - 186 + row * 58}
                width="24"
                height="34"
                className={(row + col) % 3 === 1 ? 'on' : ''}
              />
              <rect
                x={492 + col * 42}
                y={ground - 236 + row * 62}
                width="24"
                height="36"
                className={(row * 2 + col) % 4 === 1 ? 'on' : ''}
              />
            </g>
          )),
        )}
      </g>
    </>
  );
}

/**
 * The flatshare as a Berlin apartment house. Every flatmate has a window, so the house grows with
 * the WG, and the light goes out while someone owes money. Decorative: the balances list next to
 * it says the same in words.
 */
export function House({ residents, facade = '#ff9ec7', street = false }: Props) {
  const floors = Math.min(MAX_FLOORS, Math.max(2, Math.ceil(residents.length / COLUMNS)));
  const top = street ? 30 : 16;
  const wallTop = top + ROOF;
  const shopTop = wallTop + floors * FLOOR + 10;
  const ground = shopTop + GROUND_FLOOR;
  const [x, width] = street ? [0, 640] : [LEFT - 20, WIDTH + 40];

  return (
    <svg
      className="house"
      viewBox={`${x} 0 ${width} ${ground + (street ? 22 : 0)}`}
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      {street && <Street ground={ground} />}

      <rect x="226" y={top - 12} width="22" height="50" className="chimney" />
      <path d={`M${LEFT} ${wallTop}l26-${ROOF}h${WIDTH - 52}l26 ${ROOF}z`} className="roof" />
      {[0, 1].map((i) => (
        <g key={i} transform={`translate(${264 + i * 94} ${top + 18})`}>
          <path d="M-4 0 19 -14 42 0z" className="trim" />
          <rect width="38" height="34" className="attic" />
        </g>
      ))}
      <rect x={LEFT} y={wallTop} width={WIDTH} height={ground - wallTop} fill={facade} />
      <rect
        x={LEFT + WIDTH - 34}
        y={wallTop}
        width="34"
        height={ground - wallTop}
        className="shade"
      />
      <rect x={LEFT - 10} y={wallTop - 5} width={WIDTH + 20} height="11" className="trim" />

      {Array.from({ length: floors * COLUMNS }, (_, i) => (
        <Window
          key={residents[i]?.id ?? i}
          x={LEFT + 26 + (i % COLUMNS) * 88}
          y={wallTop + 27 + Math.floor(i / COLUMNS) * FLOOR}
          resident={residents[i]}
        />
      ))}

      <rect x={LEFT} y={shopTop} width={WIDTH} height={GROUND_FLOOR} className="shop" />
      <rect x={LEFT - 6} y={shopTop - 4} width={WIDTH + 12} height="8" className="trim" />
      <text x={LEFT + 88} y={shopTop + 27} textAnchor="middle" className="sign">
        Späti
      </text>
      <rect x={LEFT + 20} y={shopTop + 52} width="136" height="46" className="shop-window" />
      <path
        d={`M${LEFT + 32} ${shopTop + 98}v-20h12v20M${LEFT + 52} ${shopTop + 98}v-26h10v26M${LEFT + 70} ${shopTop + 98}v-16h18v16M${LEFT + 98} ${shopTop + 98}v-26h10v26M${LEFT + 116} ${shopTop + 98}v-20h12v20`}
        className="goods"
      />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path
          key={i}
          d={`M${LEFT + 14 + i * 25} ${shopTop + 36}h25v18a12.5 9 0 0 1-25 0z`}
          className={i % 2 ? 'awning alt' : 'awning'}
        />
      ))}
      <path d={`M${LEFT + 192} ${ground}v-62a30 30 0 0 1 60 0v62z`} className="door-frame" />
      <path d={`M${LEFT + 199} ${ground}v-60a23 23 0 0 1 46 0v60z`} className="door" />
      <path d={`M${LEFT + 199} ${ground - 60}a23 23 0 0 1 46 0z`} className="door-light" />
      <circle cx={LEFT + 236} cy={ground - 30} r="3" className="door-light" />

      {street && (
        <>
          <rect x="-1600" y={ground} width="3900" height="30" className="pavement" />
          <g className="bike" transform={`translate(488 ${ground - 20})`}>
            <circle cx="16" r="18" />
            <circle cx="74" r="18" />
            <path d="M16 0 32 -28H62L44 0H16M44 0 30 -34M24 -35H38M74 0 60 -38H70" />
          </g>
        </>
      )}
    </svg>
  );
}
