export function EmptyPanel({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="dash-empty p-6 sm:p-7">
      <p className="font-mono text-[11px] tracking-[0.24em] text-zinc-500 uppercase">{eyebrow}</p>
      <h3 className="mt-4 text-xl font-medium tracking-tight text-zinc-100 sm:text-2xl">{title}</h3>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-zinc-400">{description}</p>
    </div>
  );
}
