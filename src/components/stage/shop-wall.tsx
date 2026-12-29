import { Fragment, useId, type CSSProperties, type ReactNode } from "react";
import { DegradeHeadPath, DegradeSkin, DegradeTop, DegradeViewBox } from "@/components/brand/_paths/degrade";
import { cn } from "@/lib/cn";

/**
 * Lo que cuelga de la pared. Para poner una foto real del local: dejarla en public/barberia/ y cambiar
 * `art` por `photo: { src: "/barberia/local.webp", alt: "…" }`. La foto se recorta al cuadro.
 */
type Picture = { place: string; art?: ReactNode; photo?: { src: string; alt: string } };

const LEFT: Picture[] = [
  { place: "left-[8%] top-[9%] w-[47%] aspect-[3/4]", art: <Head look="clasico" /> },
  { place: "right-[8%] top-[15%] w-[31%] aspect-square", art: <Scissors /> },
  { place: "right-[8%] top-[calc(15%+36cqw)] w-[31%] aspect-[4/5]", art: <Head look="claro" /> },
];
const RIGHT: Picture[] = [
  { place: "left-[22%] top-[13%] w-[31%] aspect-[4/5]", art: <Head look="cano" /> },
  { place: "right-[8%] top-[9%] w-[32%] aspect-[3/4]", art: <Head look="linea" /> },
  { place: "right-[8%] top-[calc(9%+48cqw)] w-[42%] aspect-[8/5]", art: <Razor /> },
];

export function Wall() {
  return (
    <div aria-hidden="true" className="mb-wall">
      <div className="mb-wall-side">
        {LEFT.map((p, i) => (
          <Framed key={i} picture={p} index={i} />
        ))}
      </div>
      <div />
      <div className="mb-wall-side">
        <Pole />
        {RIGHT.map((p, i) => (
          <Framed key={i} picture={p} index={i + 1} />
        ))}
      </div>
    </div>
  );
}

function Framed({ picture, index }: { picture: Picture; index: number }) {
  return (
    <div className={cn("mb-frame", picture.place)} style={{ "--i": index } as CSSProperties}>
      <div className="mb-frame-mat">
        {picture.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- decorativa, ya viene achicada
          <img src={picture.photo.src} alt={picture.photo.alt} className="size-full object-cover" />
        ) : (
          picture.art
        )}
      </div>
    </div>
  );
}

/** Cartel de cortes: la misma figura del inicio, con otro pelo. Los colores están en globals.css (.mb-look-*). */
function Head({ look }: { look: "clasico" | "claro" | "cano" | "linea" }) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg viewBox={DegradeViewBox} preserveAspectRatio="xMidYMax slice" className={`mb-look mb-look-${look}`}>
      <defs>
        <clipPath id={uid}>
          <path d={DegradeHeadPath} />
        </clipPath>
      </defs>
      <DegradeSkin uid={uid} />
      <DegradeTop />
      {look === "linea" ? (
        <path
          d="M98 186L176 212L214 190L292 216M108 214L172 235L216 213L284 236"
          fill="none"
          stroke="var(--fig-skin)"
          strokeWidth="6"
          strokeLinejoin="round"
        />
      ) : null}
      <path
        d="M126 352C150 370 240 370 264 352L272 376C340 394 400 404 470 420V700H-80V420C-10 404 50 394 118 376Z"
        fill="var(--fig-cape)"
      />
      <path d="M126 352C150 370 240 370 264 352L268 368C240 386 150 386 122 368Z" fill="var(--fig-collar)" />
    </svg>
  );
}

function Scissors() {
  return (
    <svg viewBox="0 0 200 200" className="mb-look mb-look-tool">
      <g transform="rotate(38 100 100)" fill="none" stroke="var(--fig-tool)" strokeLinecap="round">
        <path d="M94 104L108 14C112 40 110 72 104 108Z" fill="var(--fig-tool)" strokeWidth="3" strokeLinejoin="round" />
        <path d="M106 104L92 14C88 40 90 72 96 108Z" fill="var(--fig-tool)" strokeWidth="3" strokeLinejoin="round" />
        <path d="M104 106L82 142M96 106L118 142" strokeWidth="8" />
        <ellipse cx="73" cy="158" rx="15" ry="19" transform="rotate(24 73 158)" strokeWidth="8" />
        <ellipse cx="127" cy="158" rx="15" ry="19" transform="rotate(-24 127 158)" strokeWidth="8" />
        <circle cx="100" cy="100" r="4" fill="var(--fig-field)" stroke="none" />
      </g>
    </svg>
  );
}

function Razor() {
  return (
    <svg viewBox="0 0 240 150" className="mb-look mb-look-tool">
      <g transform="translate(40 -26) rotate(-72 81 101)">
        <path d="M66 98L60 22Q60 14 68 14H90Q96 14 96 22L88 98Z" fill="var(--fig-tool)" />
        <path d="M66 98L60 22Q60 14 68 14H72L76 98Z" fill="var(--fig-tool-shade)" />
        <path d="M70 94H92C96 130 108 152 104 186Q102 194 94 192C84 164 66 134 70 94Z" fill="var(--fig-cape)" />
        <circle cx="81" cy="102" r="5" fill="var(--fig-tool)" />
        <path d="M84 98Q104 92 112 74" fill="none" stroke="var(--fig-tool)" strokeWidth="6" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** El poste de la puerta. Las franjas suben sin parar (transform). */
function Pole() {
  return (
    <div className="mb-pole">
      <span className="mb-pole-cap" />
      <span className="mb-pole-glass">
        <svg viewBox="0 0 40 160" preserveAspectRatio="none" className="mb-pole-stripes">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Fragment key={i}>
              <path d={`M0 ${i * 40 - 20}L40 ${i * 40 - 50}v11L0 ${i * 40 - 9}Z`} fill="var(--mb-shop-pole)" />
              <path d={`M0 ${i * 40}L40 ${i * 40 - 30}v11L0 ${i * 40 + 11}Z`} fill="var(--mb-shop-pole-alt)" />
            </Fragment>
          ))}
        </svg>
      </span>
      <span className="mb-pole-cap rotate-180" />
    </div>
  );
}

/** La mesada, con las cosas de trabajo a los costados del teléfono. */
export function Counter() {
  return (
    <div aria-hidden="true" className="mb-counter">
      <div className="mb-counter-side justify-start pl-[3vw]">
        <SprayBottle />
        <CombJar />
        <Clipper />
      </div>
      <div className="mb-counter-side justify-end pr-[3vw]">
        <Brush />
        <Pomade />
        <Tonic />
      </div>
      <div className="mb-counter-top" />
    </div>
  );
}

function SprayBottle() {
  return (
    <svg viewBox="0 0 110 220" className="h-full">
      <path d="M44 40H66V66H44Z" fill="var(--mb-shop-metal-shade)" />
      <path d="M18 14Q18 8 26 8H72Q88 10 90 26L74 24V42H40V28H18Z" fill="var(--mb-shop-item)" />
      <path d="M34 30Q26 44 30 58" fill="none" stroke="var(--mb-shop-item)" strokeWidth="7" strokeLinecap="round" />
      <path d="M44 64H66C70 84 94 90 94 118V210Q94 220 84 220H26Q16 220 16 210V118C16 90 40 84 44 64Z" fill="var(--mb-shop-metal)" />
      <path d="M16 140H94V196H16Z" fill="var(--mb-shop-item)" />
      <path d="M30 160H80M30 176H64" stroke="var(--mb-shop-metal)" strokeWidth="6" />
    </svg>
  );
}

function CombJar() {
  return (
    <svg viewBox="0 0 130 220" className="h-[92%]">
      <g transform="rotate(-9 50 110)">
        <rect x="36" y="14" width="13" height="180" rx="3" fill="var(--mb-shop-item)" />
        {Array.from({ length: 14 }, (_, i) => (
          <rect key={i} x="49" y={20 + i * 7} width="15" height="3.5" fill="var(--mb-shop-item)" />
        ))}
      </g>
      <g transform="rotate(8 84 110)">
        <rect x="78" y="34" width="12" height="170" rx="6" fill="var(--mb-shop-accent)" />
      </g>
      <path d="M20 96H110V206Q110 220 96 220H34Q20 220 20 206Z" fill="var(--mb-shop-glass)" />
      <path d="M20 132H110V206Q110 220 96 220H34Q20 220 20 206Z" fill="var(--mb-shop-liquid)" />
      <rect x="14" y="90" width="102" height="10" rx="4" fill="var(--mb-shop-metal)" />
    </svg>
  );
}

function Clipper() {
  return (
    <svg viewBox="0 0 100 220" className="h-[88%]">
      <path d="M22 14h7v14h-7zM33 14h7v14h-7zM44 14h7v14h-7zM55 14h7v14h-7zM66 14h7v14h-7z" fill="var(--mb-shop-metal)" />
      <path d="M18 26H78L74 48H22Z" fill="var(--mb-shop-metal-shade)" />
      <path d="M22 46H74C82 84 74 110 74 140V196Q74 212 60 212H36Q22 212 22 196V140C22 110 14 84 22 46Z" fill="var(--mb-shop-item)" />
      <path d="M74 78L90 96V122L77 112Z" fill="var(--mb-shop-metal)" />
      <rect x="41" y="96" width="14" height="38" rx="7" fill="var(--mb-shop-metal)" />
      <path d="M8 220V206Q8 200 14 200H82Q88 200 88 206V220Z" fill="var(--mb-shop-metal-shade)" />
    </svg>
  );
}

function Brush() {
  return (
    <svg viewBox="0 0 100 220" className="h-[62%] self-end">
      <path d="M26 92C6 50 28 8 50 8S94 50 74 92Z" fill="var(--mb-shop-metal)" />
      <path d="M38 86C32 56 38 30 44 18M62 86C68 56 62 30 56 18M50 86V16" stroke="var(--mb-shop-metal-shade)" strokeWidth="3" fill="none" />
      <path d="M24 90H76V116H24Z" fill="var(--mb-shop-metal-shade)" />
      <path d="M28 116H72C72 144 62 150 62 172C62 192 84 194 84 220H16C16 194 38 192 38 172C38 150 28 144 28 116Z" fill="var(--mb-shop-item)" />
    </svg>
  );
}

function Pomade() {
  return (
    <svg viewBox="0 0 150 110" className="h-[34%] self-end">
      <rect x="6" y="4" width="138" height="34" rx="6" fill="var(--mb-shop-metal)" />
      <path d="M12 38H138V98Q138 110 126 110H24Q12 110 12 98Z" fill="var(--mb-shop-item)" />
      <path d="M12 56H138V88H12Z" fill="var(--mb-shop-accent)" />
    </svg>
  );
}

function Tonic() {
  return (
    <svg viewBox="0 0 90 220" className="h-[80%]">
      <rect x="33" y="4" width="24" height="26" rx="4" fill="var(--mb-shop-item)" />
      <path d="M36 28H54V70C54 86 80 88 80 112V208Q80 220 68 220H22Q10 220 10 208V112C10 88 36 86 36 70Z" fill="var(--mb-shop-liquid)" />
      <path d="M10 128H80V192H10Z" fill="var(--mb-shop-metal)" />
      <path d="M22 146H68M22 160H68M22 174H50" stroke="var(--mb-shop-item)" strokeWidth="5" />
    </svg>
  );
}
