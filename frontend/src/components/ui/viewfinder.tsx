// Bốn góc ngắm camera: chi tiết nhận diện, dùng trên mọi khung ảnh chứng cứ.

type Props = {
  className?: string;
  tone?: "light" | "dark";
  inset?: number;
};

export function Viewfinder({ className = "", tone = "light", inset = 12 }: Props) {
  const color = tone === "light" ? "border-white/90" : "border-ink-900/60";
  const corner = `absolute h-5 w-5 ${color}`;
  const style = { margin: inset };
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 ${className}`}>
      <span style={style} className={`${corner} left-0 top-0 rounded-tl-md border-l-2 border-t-2`} />
      <span style={style} className={`${corner} right-0 top-0 rounded-tr-md border-r-2 border-t-2`} />
      <span style={style} className={`${corner} bottom-0 left-0 rounded-bl-md border-b-2 border-l-2`} />
      <span style={style} className={`${corner} bottom-0 right-0 rounded-br-md border-b-2 border-r-2`} />
    </div>
  );
}
