import React from "react";
import type { DiagramId } from "../types";

interface Props {
  diagramId: DiagramId;
  className?: string;
}

export const BlackboardDiagram: React.FC<Props> = ({ diagramId, className = "" }) => {
  switch (diagramId) {
    case "water_cycle":
      return (
        <svg viewBox="0 0 420 210" className={`w-full max-w-[440px] h-auto ${className}`} role="img" aria-label="Water cycle diagram">
          {/* Sun */}
          <g className="animate-chalk-in">
            <circle cx="62" cy="50" r="24" fill="none" stroke="#FDE047" strokeWidth="3" />
            <line x1="62" y1="14" x2="62" y2="21" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
            <line x1="62" y1="79" x2="62" y2="86" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
            <line x1="26" y1="50" x2="33" y2="50" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
            <line x1="91" y1="50" x2="98" y2="50" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
            <line x1="36" y1="24" x2="42" y2="30" stroke="#FDE047" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="82" y1="70" x2="88" y2="76" stroke="#FDE047" strokeWidth="2.5" strokeLinecap="round" />
            <text x="62" y="106" textAnchor="middle" fill="#FDE047" fontSize="13" fontWeight="600">Sun (सूर्य)</text>
          </g>

          {/* Clouds */}
          <g className="animate-chalk-in">
            <path
              d="M235 62 C220 62, 214 42, 232 37 C236 18, 266 15, 278 30 C295 22, 314 35, 309 50 C324 52, 322 68, 305 68 L235 68 Z"
              fill="rgba(125,211,252,0.18)"
              stroke="#E2E8F0"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <text x="272" y="20" textAnchor="middle" fill="#E2E8F0" fontSize="12" fontWeight="600">Clouds (बादल)</text>
          </g>

          {/* Rain */}
          <g stroke="#7DD3FC" strokeWidth="2.6" strokeLinecap="round" className="animate-diagram-stroke">
            <line x1="246" y1="78" x2="238" y2="108" />
            <line x1="266" y1="80" x2="258" y2="112" />
            <line x1="286" y1="78" x2="278" y2="108" />
            <line x1="306" y1="80" x2="298" y2="110" />
            <text x="342" y="98" fill="#7DD3FC" fontSize="12" fontWeight="600">Rain (वर्षा)</text>
          </g>

          {/* Mountain & River */}
          <path
            d="M280 165 L340 108 L400 165"
            fill="rgba(134,239,172,0.14)"
            stroke="#86EFAC"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M24 166 Q65 154 106 166 T188 166 T275 166"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M24 179 Q65 169 106 179 T188 179 T275 179"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.65"
          />
          <text x="120" y="198" textAnchor="middle" fill="#7DD3FC" fontSize="13" fontWeight="600">River / Ocean (नदी-समुद्र)</text>

          {/* Evaporation curved arrows */}
          <path d="M128 148 Q138 110 158 76" fill="none" stroke="#FDE047" strokeWidth="2.4" strokeDasharray="5 4" />
          <path d="M158 76 L149 82 M158 76 L160 86" fill="none" stroke="#FDE047" strokeWidth="2.4" strokeLinecap="round" />
          <text x="166" y="122" fill="#FDE047" fontSize="12" fontWeight="600">Evaporation</text>
          <text x="166" y="137" fill="#FDE047" fontSize="11">(वाष्पीकरण)</text>

          {/* Condensation arrow */}
          <path d="M168 58 Q195 48 214 50" fill="none" stroke="#E2E8F0" strokeWidth="2.2" strokeDasharray="4 3" />
          <path d="M214 50 L206 45 M214 50 L206 55" fill="none" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case "plant_parts":
      return (
        <svg viewBox="0 0 400 220" className={`w-full max-w-[400px] h-auto ${className}`} role="img" aria-label="Parts of a plant diagram">
          {/* Soil line */}
          <line x1="60" y1="158" x2="290" y2="158" stroke="#D6C7A9" strokeWidth="2.5" strokeDasharray="6 4" />
          <text x="80" y="150" fill="#D6C7A9" fontSize="11">Soil (मिट्टी)</text>

          {/* Roots */}
          <g stroke="#FDE68A" strokeWidth="2.6" fill="none" strokeLinecap="round" className="animate-diagram-stroke">
            <path d="M175 158 Q168 182 145 198" />
            <path d="M175 158 Q175 186 172 206" />
            <path d="M175 158 Q186 184 205 200" />
            <path d="M161 178 Q154 184 142 184" />
          </g>

          {/* Stem */}
          <path d="M175 158 Q173 110 175 64" stroke="#86EFAC" strokeWidth="5" fill="none" strokeLinecap="round" />

          {/* Leaves */}
          <path d="M174 124 Q132 122 126 98 Q156 96 174 124 Z" fill="rgba(134,239,172,0.22)" stroke="#86EFAC" strokeWidth="2.6" />
          <path d="M175 112 Q218 110 226 85 Q194 84 175 112 Z" fill="rgba(134,239,172,0.22)" stroke="#86EFAC" strokeWidth="2.6" />

          {/* Flower */}
          <g transform="translate(175,54)">
            <circle cx="0" cy="-16" r="10" fill="rgba(249,168,212,0.26)" stroke="#F9A8D4" strokeWidth="2.2" />
            <circle cx="15" cy="-6" r="10" fill="rgba(249,168,212,0.26)" stroke="#F9A8D4" strokeWidth="2.2" />
            <circle cx="10" cy="12" r="10" fill="rgba(249,168,212,0.26)" stroke="#F9A8D4" strokeWidth="2.2" />
            <circle cx="-10" cy="12" r="10" fill="rgba(249,168,212,0.26)" stroke="#F9A8D4" strokeWidth="2.2" />
            <circle cx="-15" cy="-6" r="10" fill="rgba(249,168,212,0.26)" stroke="#F9A8D4" strokeWidth="2.2" />
            <circle cx="0" cy="0" r="9" fill="#FDE047" />
          </g>

          {/* Labels */}
          <line x1="205" y1="50" x2="262" y2="44" stroke="#F9A8D4" strokeWidth="1.6" strokeDasharray="3 3" />
          <text x="268" y="48" fill="#F9A8D4" fontSize="13" fontWeight="600">Flower (फूल)</text>

          <line x1="226" y1="92" x2="268" y2="92" stroke="#86EFAC" strokeWidth="1.6" strokeDasharray="3 3" />
          <text x="274" y="96" fill="#86EFAC" fontSize="13" fontWeight="600">Leaf (पत्ती)</text>

          <line x1="178" y1="138" x2="268" y2="138" stroke="#FDE047" strokeWidth="1.6" strokeDasharray="3 3" />
          <text x="274" y="142" fill="#FDE047" fontSize="13" fontWeight="600">Stem (तना)</text>

          <line x1="204" y1="186" x2="268" y2="186" stroke="#7DD3FC" strokeWidth="1.6" strokeDasharray="3 3" />
          <text x="274" y="190" fill="#7DD3FC" fontSize="13" fontWeight="600">Roots (जड़)</text>
        </svg>
      );

    case "solar_system":
      return (
        <svg viewBox="0 0 430 190" className={`w-full max-w-[440px] h-auto ${className}`} role="img" aria-label="Solar system diagram">
          {/* Orbits */}
          <ellipse cx="70" cy="95" rx="68" ry="26" fill="none" stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" />
          <ellipse cx="70" cy="95" rx="115" ry="42" fill="none" stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" />
          <ellipse cx="70" cy="95" rx="170" ry="58" fill="none" stroke="rgba(255,255,255,0.25)" strokeDasharray="4 4" />
          <ellipse cx="70" cy="95" rx="235" ry="74" fill="none" stroke="rgba(255,255,255,0.2)" strokeDasharray="4 4" />
          <ellipse cx="70" cy="95" rx="305" ry="86" fill="none" stroke="rgba(255,255,255,0.18)" strokeDasharray="4 4" />

          {/* Sun */}
          <circle cx="70" cy="95" r="28" fill="#FACC15" stroke="#FEF08A" strokeWidth="3" />
          <text x="70" y="140" textAnchor="middle" fill="#FDE047" fontSize="12" fontWeight="700">Sun (सूर्य)</text>

          {/* Mercury */}
          <circle cx="136" cy="95" r="6" fill="#CBD5E1" />
          <text x="136" y="79" textAnchor="middle" fill="#E2E8F0" fontSize="10">Mercury</text>

          {/* Venus */}
          <circle cx="182" cy="84" r="9" fill="#FDBA74" />
          <text x="182" y="66" textAnchor="middle" fill="#FDBA74" fontSize="10">Venus</text>

          {/* Earth */}
          <circle cx="236" cy="108" r="11" fill="#38BDF8" stroke="#86EFAC" strokeWidth="2.2" />
          <text x="236" y="132" textAnchor="middle" fill="#7DD3FC" fontSize="11" fontWeight="600">Earth (पृथ्वी)</text>

          {/* Mars */}
          <circle cx="294" cy="70" r="8" fill="#F87171" />
          <text x="294" y="54" textAnchor="middle" fill="#FCA5A5" fontSize="10">Mars</text>

          {/* Jupiter */}
          <circle cx="354" cy="96" r="17" fill="#F59E0B" opacity="0.9" />
          <line x1="338" y1="92" x2="370" y2="92" stroke="#FEF3C7" strokeWidth="2" />
          <text x="354" y="130" textAnchor="middle" fill="#FDE68A" fontSize="11">Jupiter</text>

          {/* Saturn */}
          <ellipse cx="400" cy="60" rx="18" ry="5" fill="none" stroke="#FDE68A" strokeWidth="2" transform="rotate(-18 400 60)" />
          <circle cx="400" cy="60" r="9" fill="#E9D5FF" />
          <text x="396" y="42" textAnchor="middle" fill="#E9D5FF" fontSize="10">Saturn</text>
        </svg>
      );

    case "states_of_matter":
      return (
        <svg viewBox="0 0 420 155" className={`w-full max-w-[440px] h-auto ${className}`} role="img" aria-label="States of matter diagram">
          {/* Solid */}
          <rect x="20" y="20" width="108" height="94" rx="10" fill="rgba(125,211,252,0.12)" stroke="#7DD3FC" strokeWidth="2.4" />
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((c) => (
              <circle key={`s-${r}-${c}`} cx={47 + c * 27} cy={42 + r * 25} r="9" fill="#7DD3FC" opacity="0.9" />
            ))
          )}
          <text x="74" y="136" textAnchor="middle" fill="#7DD3FC" fontSize="13" fontWeight="600">Solid (ठोस)</text>

          {/* Liquid */}
          <rect x="156" y="20" width="108" height="94" rx="10" fill="rgba(134,239,172,0.12)" stroke="#86EFAC" strokeWidth="2.4" />
          <circle cx="184" cy="92" r="8" fill="#86EFAC" />
          <circle cx="206" cy="96" r="8" fill="#86EFAC" />
          <circle cx="229" cy="90" r="8" fill="#86EFAC" />
          <circle cx="195" cy="70" r="8" fill="#86EFAC" />
          <circle cx="218" cy="74" r="8" fill="#86EFAC" />
          <circle cx="242" cy="72" r="8" fill="#86EFAC" />
          <circle cx="180" cy="54" r="8" fill="#86EFAC" />
          <text x="210" y="136" textAnchor="middle" fill="#86EFAC" fontSize="13" fontWeight="600">Liquid (द्रव)</text>

          {/* Gas */}
          <rect x="292" y="20" width="108" height="94" rx="10" fill="rgba(253,224,71,0.1)" stroke="#FDE047" strokeWidth="2.4" />
          <circle cx="316" cy="40" r="7" fill="#FDE047" />
          <circle cx="372" cy="48" r="7" fill="#FDE047" />
          <circle cx="338" cy="74" r="7" fill="#FDE047" />
          <circle cx="380" cy="94" r="7" fill="#FDE047" />
          <circle cx="314" cy="92" r="7" fill="#FDE047" />
          <text x="346" y="136" textAnchor="middle" fill="#FDE047" fontSize="13" fontWeight="600">Gas (गैस)</text>
        </svg>
      );

    case "draw_house":
      return (
        <svg viewBox="0 0 360 190" className={`w-full max-w-[360px] h-auto ${className}`} role="img" aria-label="House drawing guide">
          <g fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="3" strokeDasharray="8 7" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="100,90 180,26 260,90" stroke="#FDE047" />
            <rect x="115" y="90" width="130" height="82" stroke="#7DD3FC" />
            <rect x="164" y="128" width="32" height="44" stroke="#86EFAC" />
            <rect x="129" y="106" width="22" height="22" stroke="#F9A8D4" />
            <rect x="209" y="106" width="22" height="22" stroke="#F9A8D4" />
          </g>
        </svg>
      );

    case "draw_flower":
      return (
        <svg viewBox="0 0 320 190" className={`w-full max-w-[320px] h-auto ${className}`} role="img" aria-label="Flower drawing guide">
          <g fill="none" strokeWidth="3" strokeDasharray="7 6" strokeLinecap="round">
            <path d="M160 100 L160 176" stroke="#86EFAC" />
            <path d="M160 144 Q124 142 122 122 Q146 122 160 144" stroke="#86EFAC" />
            <path d="M160 134 Q196 132 198 112 Q174 112 160 134" stroke="#86EFAC" />
            <circle cx="160" cy="44" r="18" stroke="#F9A8D4" />
            <circle cx="192" cy="64" r="18" stroke="#F9A8D4" />
            <circle cx="182" cy="96" r="18" stroke="#F9A8D4" />
            <circle cx="138" cy="96" r="18" stroke="#F9A8D4" />
            <circle cx="128" cy="64" r="18" stroke="#F9A8D4" />
            <circle cx="160" cy="74" r="16" stroke="#FDE047" />
          </g>
        </svg>
      );

    case "trace_A":
      return (
        <svg viewBox="0 0 260 160" className={`w-full max-w-[260px] h-auto ${className}`} role="img" aria-label="Trace letter A">
          <text x="130" y="132" textAnchor="middle" fill="none" stroke="rgba(253,224,71,0.5)" strokeWidth="3" strokeDasharray="8 6" fontSize="135" fontWeight="700" fontFamily="Outfit, sans-serif">
            A
          </text>
        </svg>
      );

    case "trace_a_hi":
      return (
        <svg viewBox="0 0 260 160" className={`w-full max-w-[260px] h-auto ${className}`} role="img" aria-label="Trace Hindi letter अ">
          <text x="130" y="128" textAnchor="middle" fill="none" stroke="rgba(253,224,71,0.52)" strokeWidth="2.8" strokeDasharray="7 6" fontSize="126" fontWeight="700" fontFamily="Noto Sans Devanagari, sans-serif">
            अ
          </text>
        </svg>
      );

    case "trace_ka_hi":
      return (
        <svg viewBox="0 0 260 160" className={`w-full max-w-[260px] h-auto ${className}`} role="img" aria-label="Trace Hindi letter क">
          <text x="130" y="128" textAnchor="middle" fill="none" stroke="rgba(125,211,252,0.52)" strokeWidth="2.8" strokeDasharray="7 6" fontSize="126" fontWeight="700" fontFamily="Noto Sans Devanagari, sans-serif">
            क
          </text>
        </svg>
      );

    case "trace_number_5":
      return (
        <svg viewBox="0 0 260 160" className={`w-full max-w-[260px] h-auto ${className}`} role="img" aria-label="Trace number 5">
          <text x="130" y="130" textAnchor="middle" fill="none" stroke="rgba(134,239,172,0.55)" strokeWidth="3" strokeDasharray="8 6" fontSize="135" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
            5
          </text>
        </svg>
      );

    default:
      return null;
  }
};
