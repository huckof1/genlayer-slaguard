interface BrandMarkProps {
  size?: number;
}

/**
 * Official GenLayer geometric mark (exact polygon geometry from genlayer.com / studio.genlayer.com).
 */
export function BrandMark({ size = 32 }: BrandMarkProps) {
  return (
    <span
      style={{ width: size, height: size }}
      className="relative inline-flex shrink-0 items-center justify-center rounded-[10px] border border-white/[0.12] bg-[#121319] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
    >
      <svg
        width={Math.round(size * 0.64)}
        height={Math.round(size * 0.6)}
        viewBox="0 0 71.685 67.410"
        fill="none"
        aria-hidden="true"
      >
        <polygon
          points="32.455 23.723 20.210 49.156 31.743 54.922 0 67.410 32.455 0"
          fill="#FFFFFF"
        />
        <polygon
          points="39.230 23.723 51.475 49.156 39.942 54.922 71.685 67.410 39.230 0"
          fill="#FFFFFF"
        />
        <polygon
          points="35.842 32.306 42.475 46.081 35.842 49.397 29.210 46.081"
          fill="#9E8BFF"
        />
      </svg>
    </span>
  );
}
