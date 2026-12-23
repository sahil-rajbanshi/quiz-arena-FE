import React from 'react';

function Spark({x, y, size = 12, fill = '#ffd58b'}) {
  return <path d={`M ${x} ${y-size} Q ${x+size*.22} ${y-size*.22} ${x+size} ${y} Q ${x+size*.22} ${y+size*.22} ${x} ${y+size} Q ${x-size*.22} ${y+size*.22} ${x-size} ${y} Q ${x-size*.22} ${y-size*.22} ${x} ${y-size}Z`} fill={fill}/>;
}

export function TrophyArt() {
  return <svg className="trophy-art" viewBox="60 -12 440 310" fill="none" aria-hidden="true">
    <defs>
      <pattern id="stageDots" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#ffad80" opacity=".45"/></pattern>
      <linearGradient id="cupFace" x1="225" y1="54" x2="337" y2="173" gradientUnits="userSpaceOnUse"><stop stopColor="#ffe0a0"/><stop offset="1" stopColor="#f9a75b"/></linearGradient>
    </defs>
    <circle cx="292" cy="137" r="145" stroke="#f98b63" strokeWidth="1" opacity=".35"/>
    <circle cx="292" cy="137" r="127" stroke="#f98b63" strokeWidth="1.2" opacity=".65"/>
    <circle cx="292" cy="137" r="112" stroke="#f98b63" strokeWidth="1" strokeDasharray="3 6" opacity=".75"/>
    <path d="M292 0v25M425 137h25M158 137h-22M292 251v31" stroke="#ffad80" opacity=".65"/>
    <path d="M402 40l-18 19M185 44l19 18M407 226l-18-17" stroke="#ffad80" opacity=".6"/>
    <path d="M47 201 158 77l47 149z" fill="url(#stageDots)" opacity=".8"/>
    <ellipse cx="293" cy="256" rx="136" ry="20" fill="#74281f" opacity=".45"/>
    <path d="m173 221 115-32 126 31-116 38z" fill="#f88d66" stroke="#63251e" strokeWidth="2" strokeLinejoin="round"/>
    <path d="m173 221 125 37v18l-125-37z" fill="#e96543" stroke="#63251e" strokeWidth="2" strokeLinejoin="round"/>
    <path d="m298 258 116-38v18l-116 38z" fill="#9c3627" stroke="#63251e" strokeWidth="2" strokeLinejoin="round"/>
    <path d="m192 204 96-27 105 26-96 32z" fill="#ffc184" stroke="#63251e" strokeWidth="2" strokeLinejoin="round"/>
    <path d="m192 204 105 31v18l-105-32z" fill="#f08052" stroke="#63251e" strokeWidth="2" strokeLinejoin="round"/>
    <path d="m297 235 96-32v17l-96 33z" fill="#b3442b" stroke="#63251e" strokeWidth="2" strokeLinejoin="round"/>
    <path d="m238 199 47-15 53 14-48 17z" fill="#ffdb99" stroke="#63251e" strokeWidth="2"/>
    <path d="m238 199 52 16v12l-52-16z" fill="#efa45e" stroke="#63251e" strokeWidth="2"/>
    <path d="m290 215 48-17v12l-48 17z" fill="#c26b38" stroke="#63251e" strokeWidth="2"/>
    <path d="M234 65c-24-11-42-4-41 14 1 27 21 45 49 48l4-12c-23-4-38-17-39-34 0-8 9-10 24-5z" fill="#f8a85d" stroke="#63251e" strokeWidth="3" strokeLinejoin="round"/>
    <path d="M342 65c25-11 43-4 42 14-1 27-21 45-49 48l-4-12c23-4 38-17 39-34 0-8-9-10-24-5z" fill="#e98646" stroke="#63251e" strokeWidth="3" strokeLinejoin="round"/>
    <path d="M277 139h26l-3 32 17 19-29 9-28-9 18-19z" fill="#f5a358" stroke="#63251e" strokeWidth="3" strokeLinejoin="round"/>
    <path d="m289 147 14-8-3 32 17 19-29 9z" fill="#cf6e38" opacity=".8"/>
    <path d="M226 51c2 48 12 83 58 100 41-12 63-50 65-100z" fill="url(#cupFace)" stroke="#63251e" strokeWidth="3" strokeLinejoin="round"/>
    <path d="M319 58c-1 38-13 69-35 93 41-12 63-50 65-100z" fill="#e98a48" opacity=".85"/>
    <path d="M226 51c14-12 97-15 123 0-16 14-99 18-123 0z" fill="#ffe3a4" stroke="#63251e" strokeWidth="3"/>
    <path d="M239 51c21-6 72-8 96 0-21 7-74 9-96 0z" fill="#b85532"/>
    <path d="m278 76 9 13 16-1-10 12 4 15-15-7-13 9 3-16-12-10 16-2z" fill="#c75d30" stroke="#743120" strokeWidth="2" strokeLinejoin="round"/>
    <path d="M240 73c2 15 5 24 10 32" stroke="#fff0be" strokeWidth="4" strokeLinecap="round"/>
    <g transform="translate(88 53) rotate(-15)"><rect width="53" height="43" rx="7" fill="#f9bc78" stroke="#63251e" strokeWidth="2.5"/><path d="m15 23 8 7 16-18" stroke="#853524" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/></g>
    <g transform="translate(424 151) rotate(13)"><rect width="44" height="37" rx="7" fill="#f48460" stroke="#63251e" strokeWidth="2.5"/><path d="m13 20 6 6 13-14" stroke="#853524" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/></g>
    <Spark x={160} y={39} size={12}/><Spark x={412} y={68} size={15}/><Spark x={126} y={157} size={8}/><Spark x={459} y={105} size={7}/>
    <path d="m177 75 7 4m210 112 8 5M145 190l-5 7" stroke="#ffd18e" strokeWidth="3" strokeLinecap="round"/>
  </svg>;
}

export function TopicArt({kind = 'science'}) {
  const common = {viewBox:'0 0 340 160', fill:'none', 'aria-hidden':true, className:'topic-art'};
  if (kind === 'geography') return <svg {...common}>
    <circle cx="171" cy="82" r="66" stroke="#7e9c79" strokeWidth="1" strokeDasharray="3 5"/>
    <path d="M41 117c48-22 194-33 256-18" stroke="#91ae88" strokeWidth="1.2"/>
    <ellipse cx="170" cy="139" rx="57" ry="7" fill="#75977c" opacity=".35"/>
    <path d="M166 116v19m-24 4q27-9 55 0" stroke="#375c49" strokeWidth="5" strokeLinecap="round"/>
    <path d="M130 31c-34 22-45 66-21 99m19 5 7 3m-14-113 11-4" stroke="#476c53" strokeWidth="4" strokeLinecap="round"/>
    <circle cx="170" cy="77" r="50" fill="#80ab8a" stroke="#375c49" strokeWidth="2.5"/>
    <path d="M126 52l15-14 15-5 5 8-8 9 4 10-10 7-4 14-12 3-10-11zM157 83l13-7 12 4 8 14-10 12-5 17-9 4-6-17-8-13zM185 30l17 6 12 11 5 13-12 5-11-7-10 6-8-7 4-11-6-7zM201 88l13-3 6 8-5 10-13 4-6-7z" fill="#e5d697" stroke="#476c53" strokeWidth="1.5" strokeLinejoin="round"/>
    <ellipse cx="170" cy="77" rx="24" ry="50" stroke="#476c53" strokeWidth="1" opacity=".6"/>
    <path d="M122 76h96M130 51q40 12 80 0m-80 51q40-12 80 0" stroke="#476c53" strokeWidth="1" opacity=".65"/>
    <Spark x={87} y={46} size={9} fill="#648665"/><Spark x={253} y={110} size={10} fill="#648665"/>
  </svg>;
  if (kind === 'pop culture') return <svg {...common}>
    <circle cx="170" cy="82" r="65" stroke="#bc8a72" strokeWidth="1" strokeDasharray="3 5"/>
    <ellipse cx="176" cy="138" rx="76" ry="8" fill="#a86d56" opacity=".25"/>
    <g transform="rotate(-8 169 83)">
      <path d="M108 68h120v63q0 7-8 7h-104q-8 0-8-8z" fill="#b96043" stroke="#673b32" strokeWidth="2.5"/>
      <path d="M114 76h108v46h-108z" fill="#ed9969" stroke="#673b32" strokeWidth="1.5"/>
      <path d="M121 89h54m-54 9h82m-82 13h42" stroke="#8e4937" strokeWidth="2.5" strokeLinecap="round"/>
      <path d="m106 66 120-23 5 20-121 23z" fill="#704235" stroke="#673b32" strokeWidth="2.5"/>
      <path d="m116 64 16-3 11 13-17 4zm31-6 17-3 10 13-16 4zm32-6 16-3 11 13-16 3zm31-6 15-3 5 18-10 2z" fill="#ffd29a"/>
      <path d="m108 55 107-30 6 18-109 30z" fill="#f7b781" stroke="#673b32" strokeWidth="2.5"/>
      <path d="m117 53 15-4 12 15-15 4zm29-8 15-4 13 15-15 4zm30-8 15-4 13 15-15 4zm29-8 10-3 5 16-5 2z" fill="#704235"/>
      <circle cx="112" cy="66" r="4" fill="#ffd29a" stroke="#673b32" strokeWidth="1.5"/>
    </g>
    <Spark x={77} y={62} size={11} fill="#9b543d"/><Spark x={261} y={56} size={9} fill="#9b543d"/>
  </svg>;
  if (kind === 'history') return <svg {...common}>
    <circle cx="170" cy="80" r="62" stroke="#a58b69" strokeDasharray="3 5"/>
    <ellipse cx="170" cy="141" rx="61" ry="7" fill="#9c805e" opacity=".25"/>
    <path d="M147 29h45l-5 13c-3 14 3 22 15 33 18 22 3 48-19 57h-26c-22-9-37-35-19-57 12-11 18-19 15-33z" fill="#ca8050" stroke="#6d4533" strokeWidth="2.5"/>
    <path d="M145 65c-29-13-34 14-13 31m64-31c29-13 34 14 13 31" stroke="#6d4533" strokeWidth="5"/>
    <path d="M137 83q32 13 66 0l4 13q-37 15-74 0z" fill="#754a35"/>
    <path d="M151 37h36m-30 95-4 7h35l-5-7" stroke="#6d4533" strokeWidth="3"/>
    <path d="m145 93 8-5 8 9 8-6 8 8 8-8 9 4" stroke="#e8b27b" strokeWidth="2"/>
    <Spark x={94} y={49} size={10} fill="#a77849"/><Spark x={248} y={109} size={9} fill="#a77849"/>
  </svg>;
  if (kind === 'music') return <svg {...common}>
    <circle cx="170" cy="80" r="62" stroke="#9a82a1" strokeDasharray="3 5"/>
    <circle cx="170" cy="80" r="54" fill="#694d70" stroke="#49344e" strokeWidth="3"/>
    {[44,36,28].map(r=><circle key={r} cx="170" cy="80" r={r} stroke="#b69bbb" strokeWidth="1.3"/>)}
    <circle cx="170" cy="80" r="18" fill="#e4a678" stroke="#49344e" strokeWidth="2"/><circle cx="170" cy="80" r="3" fill="#49344e"/>
    <Spark x={88} y={49} size={10} fill="#8d6b96"/><Spark x={252} y={103} size={10} fill="#8d6b96"/>
  </svg>;
  return <svg {...common}>
    <circle cx="171" cy="80" r="65" stroke="#aa9272" strokeWidth="1" strokeDasharray="3 5"/>
    <ellipse cx="173" cy="139" rx="62" ry="7" fill="#9a7750" opacity=".25"/>
    <g transform="rotate(-18 170 79)">
      <ellipse cx="170" cy="83" rx="75" ry="17" fill="#c36c43" stroke="#754630" strokeWidth="2.5"/>
      <circle cx="170" cy="76" r="40" fill="#e99755" stroke="#754630" strokeWidth="2.5"/>
      <path d="M147 45c19-11 39-8 52 7-21-6-37 2-52-7z" fill="#ffc77b"/>
      <path d="M134 74c-3 24 14 41 36 42 19 1 35-10 40-25-23 13-52 11-76-17z" fill="#cf7040"/>
      <path d="M98 83c20 18 122 20 145 0-7 22-125 30-145 0z" fill="#f0a45e" stroke="#754630" strokeWidth="2.5"/>
    </g>
    <Spark x={91} y={49} size={10} fill="#aa7445"/><Spark x={250} y={47} size={13} fill="#aa7445"/><Spark x={268} y={101} size={6} fill="#aa7445"/>
  </svg>;
}
