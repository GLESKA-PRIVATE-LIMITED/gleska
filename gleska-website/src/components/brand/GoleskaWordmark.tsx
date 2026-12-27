import Link from "next/link";

const BRAND_SUBTITLE = "GLESKA PRIVATE LIMITED";

interface GoleskaWordmarkProps {
  href: string;
  /** Font-size classes for the GOLESKA line. */
  titleSizeClass?: string;
  /** Font-size classes for the GLESKA PRIVATE LIMITED line. */
  subtitleSizeClass?: string;
  onClick?: () => void;
  ariaLabel?: string;
}

/**
 * Two-line typographic wordmark shared by the website navbar and the account sidebars.
 * The negative right margin cancels the letter-spacing after the final "A", so the box ends at the
 * A's edge; the subtitle letters are spread across that width, so "G" and "D" line up with it.
 */
export default function GoleskaWordmark({
  href,
  titleSizeClass = "text-xl sm:text-[1.7rem]",
  subtitleSizeClass = "text-[0.45rem] sm:text-[0.55rem]",
  onClick,
  ariaLabel = "GOLESKA – Gleska Private Limited, home",
}: GoleskaWordmarkProps) {
  return (
    <Link href={href} onClick={onClick} aria-label={ariaLabel} className="inline-flex flex-col justify-center leading-none select-none">
      <span className={`mr-[-0.06em] whitespace-nowrap font-black uppercase tracking-[0.06em] text-slate-900 dark:text-white ${titleSizeClass}`}>
        GOLESKA
      </span>
      <span
        aria-hidden="true"
        className={`mt-1 flex justify-between whitespace-nowrap font-semibold uppercase text-slate-500 dark:text-slate-400 ${subtitleSizeClass}`}
      >
        {Array.from(BRAND_SUBTITLE).map((char, index) => (
          <span key={index}>{char === " " ? "\u00A0" : char}</span>
        ))}
      </span>
    </Link>
  );
}
