import { cn } from "./ui";

export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" fill="#123c29" />
      <path d="M8.5 23.5c-.4-8.3 5.6-14.3 15.5-15 .2 9.8-5.6 15.6-14.3 15.6" fill="#86b74f" />
      <path
        d="M10.6 21.4 19.4 12.6M14.9 12.6h4.5v4.5"
        fill="none"
        stroke="#123c29"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({
  className,
  light,
  size = 30,
}: {
  className?: string;
  light?: boolean;
  size?: number;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark size={size} />
      <span
        className={cn(
          "text-[19px] font-extrabold tracking-tight",
          light ? "text-white" : "text-stone-900",
        )}
      >
        Agro<span className={light ? "text-leaf-300" : "text-leaf-600"}>Upp</span>
      </span>
    </span>
  );
}
