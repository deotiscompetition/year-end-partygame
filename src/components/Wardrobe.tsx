import type { Style } from "@/game/avatar";

type Paint = { cloth: string; gold: string };
const ivory = "#fff6de";
const navy = "#272247";
const red = "#f73d5e";

export function Tailoring({ kind, cloth, gold }: Paint & { kind: Style["clothes"] }) {
  const belt = <path d="M-12 74H12" stroke={gold} strokeWidth="3" />;
  const lapel = <path d="M-10 61L0 73L10 61L4 62L0 67L-4 62Z" fill={ivory}/>;
  const buttons = <path d="M0 69V80" stroke={gold} strokeWidth="2" strokeDasharray="2 2"/>;
  const skirt = <path d="M-11 70L-17 87Q0 91 17 87L11 70Z" fill={cloth}/>;
  switch (kind) {
    case "hoodie": return <><path d="M-15 60Q0 74 15 60M-4 65V72M4 65V72" stroke={ivory} strokeWidth="2" fill="none"/><path d="M-6 73H6L10 79H-10Z" fill="#0003"/></>;
    case "sailor": return <>{lapel}<path d="M-12 62L0 74L12 62" stroke={navy} strokeWidth="2" fill="none"/><path d="M-6 68L6 74V68L-6 74Z" fill={red}/></>;
    case "suit": return <><path fill={navy} d="M-10 61L0 67L10 61L5 69L9 71L0 80L-9 71L-5 69Z"/>{lapel}<path fill={red} d="M0 64L3 72L0 75L-3 72Z"/></>;
    case "jersey": return <><path d="M-17 63L-12 68M17 63L12 68M-4 66H4L-2 77M-11 80H11" fill="none" stroke={ivory} strokeWidth="3"/></>;
    case "robe": return <>{skirt}<path d="M-9 61L0 72L9 61M0 71V88" stroke={gold} strokeWidth="2" fill="none"/>{belt}</>;
    case "knight": return <><path fill="#c2d5ed" d="M-10 63L0 66L10 63V74L0 81L-10 74Z"/><path fill={gold} d="M-6 68H6L0 76Z"/>{[-16,16].map(x=><ellipse key={x} cx={x} cy="64" rx="7" ry="4" fill="#7885ad"/>)}</>;
    case "chef": return <><path d="M-8 61L8 67V81H-9Z" fill={ivory}/><path d="M-4 68V80M4 68V80" stroke={navy} strokeDasharray="2 2" strokeWidth="2"/><path d="M-9 62L0 67L9 62" stroke={red} strokeWidth="2" fill="none"/></>;
    case "doctor": return <>{lapel}<path d="M-9 61Q-12 74 -6 74Q0 74 -3 65" stroke={navy} strokeWidth="1.5" fill="none"/><path d="M6 70V78M2 74H10" stroke={red} strokeWidth="2.6"/></>;
    case "pirate": return <><path d="M-12 66H12M-12 71H12M-12 76H12" stroke={ivory} strokeWidth="2"/><path d="M-14 80L13 63" stroke={navy} strokeWidth="5"/><circle cy="72" r="3" fill={gold}/></>;
    case "jacket": return <><path d="M0 63V82M-11 72L-6 76M11 72L6 76" stroke={navy} strokeWidth="2"/>{buttons}</>;
    case "sweater": return <><path d="M-12 68L-6 73L0 68L6 73L12 68M-11 79H11" stroke={ivory} strokeWidth="3" fill="none"/><path d="M-12 75H12" stroke={red} strokeWidth="2" strokeDasharray="2 2"/></>;
    case "kimono": return <>{skirt}<path d="M-9 61L5 73M9 61L-7 75" stroke={ivory} strokeWidth="3"/><path d="M-12 74H12" stroke={red} strokeWidth="5"/>{belt}</>;
    case "cape": return <><path d="M-10 61L-26 85L-11 81L0 66L11 81L26 85L10 61Z" fill={cloth} stroke={gold} strokeWidth="2"/><circle cy="66" r="4" fill={gold}/></>;
    case "vest": return <><path d="M-7 61L0 69L7 61L3 64V82H-3V64Z" fill={navy}/>{buttons}</>;
    case "tutu": return <>{[-16,-8,0,8,16].map(x=><ellipse key={x} cx={x} cy="79" rx="7" ry="5" fill={ivory}/>)}<path d="M-10 71L-21 79H21L10 71Z" fill={cloth}/>{belt}</>;
    case "raincoat": return <>{skirt}<path d="M0 63V88" stroke={navy} strokeWidth="2"/>{buttons}<path d="M-15 83H15" stroke={ivory} strokeWidth="3"/></>;
  }
  return null;
}

export function Prop({ kind, gold }: { kind: Style["item"]; gold: string }) {
  const star = <g>
    <path d="M0 -36L4 -28L13 -27L6 -20L8 -11L0 -15L-8 -11L-6 -20L-13 -27L-4 -28Z" fill={gold} stroke="#ab5325" strokeWidth=".7"/>
    <path d="M0 -35L0 -23L-12 -27L-4 -28Z" fill="#fffdd1"/>
    <path d="M0 -23L7 -12L6 -20L12 -27Z" fill="#ff9600"/>
    <path d="M0 -23L-7 -12L0 -15Z" fill="#ffdc54"/>
    <path d="M-3 -25L0 -28L3 -25L0 -21Z" fill="#fffbd2"/>
  </g>;
  const stick = <path d="M0 1V-23" stroke="#a36334" strokeWidth="3"/>;
  switch (kind) {
    case "wand": return <>{stick}{star}</>;
    case "sword": return <>{stick}<path fill="#bcebff" stroke="#426896" d="M-4 -9V-30L0 -39L4 -30V-9Z"/><path stroke={gold} strokeWidth="5" d="M-9 -9H9"/></>;
    case "shield": return <path fill="#4277cc" stroke={gold} strokeWidth="3" d="M0 2Q-13 -6 -12 -23L0 -27L12 -23Q13 -6 0 2Z"/>;
    case "balloon": return <><path d="M0 0Q-8 -11 0 -20" fill="none" stroke="white" strokeWidth="1.5"/><ellipse cy="-29" rx="10" ry="12" fill={red}/><ellipse cx="-4" cy="-34" rx="2" ry="3" fill="white"/></>;
    case "star": return <g transform="translate(0 10)">{star}</g>;
    case "heart": return <path d="M0 -2C-27 -23 -6 -30 0 -20C6 -30 27 -23 0 -2" fill={red}/>;
    case "candy": return <>{stick}<circle cy="-23" r="11" fill="#ff70a8"/><path d="M0 -23Q3 -27 5 -23Q5 -16 -2 -17Q-13 -20 -5 -31" stroke="white" strokeWidth="3" fill="none"/></>;
    case "donut": return <><circle cy="-12" r="8" stroke="#c77933" strokeWidth="10" fill="none"/><circle cy="-14" r="8" stroke="#ff90b5" strokeWidth="8" fill="none"/><circle cy="-14" r="8" stroke="white" strokeWidth="2" strokeDasharray="3 5" fill="none"/></>;
    case "carrot": return <><path d="M0 2L-8 -21Q0 -27 8 -21Z" fill="#ff7913"/><path d="M0 -20L-8 -32L-1 -27L2 -36L4 -28L10 -31L5 -22Z" fill="#55cb45"/></>;
    case "fish": return <><path fill="#46ccff" d="M0 1L-8 -7Q-16 -25 0 -31Q16 -25 8 -7L0 1L8 5H-8Z"/><circle cx="4" cy="-22" r="2" fill={navy}/></>;
    case "guitar": return <><rect x="-2" y="-36" width="4" height="29" fill="#87462b"/><circle cy="-9" r="10" fill="#f79434"/><circle cy="-16" r="7" fill="#f79434"/><circle cy="-12" r="4" fill={navy}/></>;
    case "mic": return <><path d="M0 0V-20" stroke={navy} strokeWidth="6"/><circle cy="-23" r="8" fill="#999bbf" stroke={navy} strokeWidth="2"/><path d="M-7 -23H7" stroke={navy} strokeWidth="2"/></>;
    case "flag": return <><path d="M0 2V-34" stroke="#805632" strokeWidth="3"/><path fill={red} d="M0 -34L16 -25L0 -16Z"/></>;
    case "bat": return <><path d="M-2 0L-5 -31Q0 -39 5 -31L2 0Z" fill="#eeae66"/><path d="M0 1V-10" stroke={navy} strokeWidth="5"/></>;
    case "gift": return <><rect x="-11" y="-23" width="22" height="20" rx="3" fill={red}/><path d="M0 -3V-23M-11 -17H11" stroke={gold} strokeWidth="4"/><path fill={gold} d="M-7 -29L7 -22V-29L-7 -22Z"/></>;
    case "lantern": return <>{stick}<rect x="-9" y="-30" width="18" height="21" rx="5" fill={gold} stroke={navy} strokeWidth="3"/><path d="M-7 -30Q0 -45 7 -30" stroke={navy} strokeWidth="2" fill="none"/><ellipse cy="-19" rx="3" ry="6" fill="white"/></>;
  }
  return null;
}

export function Headwear({ kind, cloth, gold }: Paint & { kind: Style["hat"] }) {
  const dome = <path d="M-16 19Q-16 3 0 3Q16 3 16 19Z" fill={cloth}/>;
  const brim = <ellipse cy="19" rx="21" ry="4" fill={cloth}/>;
  switch (kind) {
    case "beanie": return <>{dome}<circle cy="4" r="5" fill={ivory}/><rect x="-17" y="15" width="34" height="7" rx="3" fill={cloth} stroke={ivory}/></>;
    case "cowboy": return <><path d="M-15 17L-11 3L0 6L11 3L15 17" fill="#af5e29"/><path d="M-22 12Q0 22 22 12Q21 25 0 22Q-21 25 -22 12" fill="#df9040"/><circle cy="15" r="4" fill={gold}/></>;
    case "witch": case "wizard": return <><path d="M-15 19L-3 1L11 4L5 6L15 19Z" fill={kind==="witch"?"#472071":"#2441ad"}/><ellipse cy="20" rx="23" ry="4" fill={navy}/><path d="M-11 15H12" stroke={gold} strokeWidth="3"/>{kind==="wizard"&&<path fill={gold} d="M0 4L2 7L6 8L3 10L3 13L0 11L-4 13L-3 9L-6 7L-2 7Z"/>}</>;
    case "santa": return <><path d="M-17 19Q-6 -12 23 14L12 11L16 19" fill={red}/><circle cx="22" cy="14" r="5" fill={ivory}/><rect x="-18" y="16" width="36" height="7" rx="3" fill={ivory}/></>;
    case "chef": return <><rect x="-13" y="8" width="26" height="14" rx="3" fill={ivory}/>{[-10,0,10].map(x=><circle key={x} cx={x} cy={x?10:6} r="8" fill="white"/>)}<path d="M-12 18H12" stroke={red} strokeWidth="2"/></>;
    case "helmet": return <>{dome}{brim}<path d="M0 4V18" stroke={gold} strokeWidth="5"/><rect x="-4" y="9" width="8" height="7" fill={ivory}/></>;
    case "beret": return <><ellipse cy="14" rx="20" ry="9" transform="rotate(-10)" fill={cloth}/><path d="M0 8V2" stroke={navy} strokeWidth="3"/></>;
    case "sailor": return <><path d="M-18 6Q0 13 18 6L13 21H-13Z" fill={ivory}/><path d="M-14 17H14" stroke={navy} strokeWidth="4"/><circle cy="14" r="4" fill={gold}/></>;
    case "halo": return <ellipse cy="6" rx="20" ry="5" stroke={gold} strokeWidth="4" fill="none"/>;
    case "bow": return <><path d="M0 11Q-21 -6 -17 17Q-15 24 0 13Q17 25 17 15Q19 -6 0 11" fill={cloth}/><circle cy="12" r="5" fill={gold}/></>;
    case "top": return <><rect x="-14" y="1" width="28" height="19" rx="2" fill={navy}/><path d="M-14 14H14" stroke={red} strokeWidth="5"/><ellipse cy="20" rx="19" ry="3" fill={navy}/></>;
    case "visor": return <><rect x="-16" y="12" width="32" height="7" rx="3" fill={ivory}/>{brim}</>;
    case "straw": return <><ellipse cy="16" rx="15" ry="12" fill={gold}/><path d="M-15 16H15" stroke={red} strokeWidth="4"/><ellipse cy="20" rx="24" ry="4" fill={gold}/></>;
    case "flower": return <>{[-16,-8,0,8,16].map(x=><g key={x} transform={`translate(${x},${10+x*x/30})`}><circle r="6" fill={x%16?ivory:"#ff7094"}/><circle r="2.6" fill={gold}/></g>)}</>;
    case "pilot": return <>{dome}{[-8,8].map(x=><g key={x} transform={`translate(${x} 15)`}>
      <ellipse rx="8" ry="6" fill={gold} stroke={navy} strokeWidth="1.3"/>
      <ellipse rx="6.5" ry="4.7" fill="#315687" stroke={navy}/>
      <path d="M-6 0Q-5 5 1 4Q6 3 6 0Q-1 3 -6 0" fill="#3dc6e6"/>
      <path d="M-4 -1Q-2 -3 1 -3" stroke="#fffcdf" strokeLinecap="round" strokeWidth="1.6" fill="none"/>
    </g>)}</>;
  }
  return null;
}
