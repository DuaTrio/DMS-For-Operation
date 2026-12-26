// Simbol MODA sebagai SVG inline, supaya tiap bagiannya bisa dianimasikan.
export default function Mark({ size = 64, loop = false }: { size?: number; loop?: boolean }) {
  return (
    <svg className={`mark${loop ? " loop" : ""}`} width={size} height={size * (100 / 120)} viewBox="0 0 120 100" aria-hidden="true">
      <path className="mark-left" d="M0 0H24L77 53L60 70L24 34V100H0Z" />
      <path className="mark-right" d="M120 0H96L43 53L60 70L96 34V100H120Z" />
      <path className="mark-point" d="M60 36L77 53L60 70L43 53Z" />
    </svg>
  );
}
