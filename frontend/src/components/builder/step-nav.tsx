export type StepId = "tools" | "alerts";

const steps: { id: StepId; label: string }[] = [
  { id: "tools", label: "Name and tools" },
  { id: "alerts", label: "Alert settings" },
];

type Props = {
  current: StepId;
  /** Numbered steps when the order matters, plain tabs when it doesn't. */
  ordered: boolean;
  onSelect: (step: StepId) => void;
};

export function StepNav({ current, ordered, onSelect }: Props) {
  if (!ordered) {
    return (
      <div className="flex gap-1" role="group" aria-label="Sections">
        {steps.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-current={current === id ? "true" : undefined}
            onClick={() => onSelect(id)}
            className={`h-8 rounded-lg px-3 text-sm transition-colors ${
              current === id ? "bg-raised font-medium text-ink" : "text-ink-2 hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    );
  }

  return (
    <ol className="flex items-center gap-2 text-sm">
      {steps.map(({ id, label }, index) => (
        <li key={id} className="flex items-center gap-2">
          {index > 0 && <span className="h-px w-5 bg-line-strong" aria-hidden="true" />}
          <button
            type="button"
            aria-current={current === id ? "step" : undefined}
            onClick={() => onSelect(id)}
            className={`flex items-center gap-2 rounded-md py-1 ${
              current === id ? "font-medium text-ink" : "text-ink-3 hover:text-ink-2"
            }`}
          >
            <span
              className={`grid size-5 place-items-center rounded-full text-xs tabular-nums ${
                current === id ? "bg-ink text-canvas" : "bg-line text-ink-2"
              }`}
            >
              {index + 1}
            </span>
            {label}
          </button>
        </li>
      ))}
    </ol>
  );
}
