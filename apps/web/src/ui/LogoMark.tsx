// LLStudio symbol, small-size cut for dark bars (master: brand/llstudio/llstudio-symbol-small-dark.svg).
// tight: crop to the letters so the mark can sit on the text baseline as "LL".
export function LogoMark({ tight = false }: { tight?: boolean }) {
  return (
    <svg viewBox={tight ? '48 40 160 176' : '32 32 192 192'} aria-hidden="true">
      <path
        fill="#FFF5E0"
        d="M56 40L86 40A8 8 0 0 1 94 48L94 168A4 4 0 0 0 98 172L120 172A8 8 0 0 1 128 180L128 208A8 8 0 0 1 120 216L56 216A8 8 0 0 1 48 208L48 48A8 8 0 0 1 56 40Z"
      />
      <path
        fill="#F6BD22"
        d="M162.07 42.7L178.07 46.99A8 8 0 0 1 184 54.71L184 163.02A4 4 0 0 0 188.54 166.98L198.91 165.56A8 8 0 0 1 208 173.48L208 194.86A8 8 0 0 1 202.07 202.58L162.07 213.3A8 8 0 0 1 152 205.57L152 50.43A8 8 0 0 1 162.07 42.7Z"
      />
    </svg>
  );
}
