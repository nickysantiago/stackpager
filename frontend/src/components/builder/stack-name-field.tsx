import { useId } from "react";
import { Panel } from "../app/panel";

type Props = {
  value: string;
  /** Used as the name when the box is left empty. Blank until a tool is picked. */
  suggestion: string;
  onChange: (value: string) => void;
};

export function StackNameField({ value, suggestion, onChange }: Props) {
  const id = useId();
  return (
    <Panel className="px-5 py-5 sm:px-6">
      <label htmlFor={id} className="text-[15px] font-medium">
        Stack name
      </label>
      <input
        id={id}
        value={value}
        maxLength={60}
        autoComplete="off"
        placeholder={suggestion || "Storefront"}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={`${id}-help`}
        className="mt-3 h-10 w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm light:bg-surface placeholder:text-ink-3"
      />
      <p id={`${id}-help`} className="mt-2 text-[13px] text-ink-3">
        Leave it empty to name the stack after its tools.
      </p>
    </Panel>
  );
}
