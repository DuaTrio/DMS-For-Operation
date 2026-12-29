// Simbol SEDIA sebagai SVG inline, supaya laci tengahnya bisa dianimasikan.
export default function Mark({ size = 64, loop = false }: { size?: number; loop?: boolean }) {
  return (
    <svg className={`mark${loop ? " loop" : ""}`} width={size} height={size} viewBox="0 0 64 64" fillRule="evenodd" aria-hidden="true">
      <path className="mark-shut" d="M10 8H42a4 4 0 0 1 4 4V22H6V12a4 4 0 0 1 4-4ZM19 13.25V16.75H33V13.25Z" />
      <path className="mark-open" d="M18 25H54a4 4 0 0 1 4 4V35a4 4 0 0 1-4 4H18ZM31 30.25V33.75H45V30.25Z" />
      <path className="mark-shut" d="M6 42H46V52a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4ZM19 47.25V50.75H33V47.25Z" />
    </svg>
  );
}
