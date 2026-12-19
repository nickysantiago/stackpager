import type { AlertDetail } from "@/lib/alerts";
import { getTool } from "@/lib/catalog";
import { describeAffected } from "@/lib/versions";

/** Microsoft and Red Hat list dozens of products in one record. */
const SHOWN = 5;

type Group = { name: string; ranges: string[] };

function GroupList({ groups, named }: { groups: Group[]; named: boolean }) {
  return (
    <ul className="space-y-2">
      {groups.map(({ name, ranges }) => (
        <li key={name} className="break-words">
          {named && <span className="block text-[13px] text-ink-2">{name}</span>}
          {ranges.length === 0
            ? "Not listed"
            : ranges.map((range) => (
                <span key={range} className="block">
                  {range}
                </span>
              ))}
        </li>
      ))}
    </ul>
  );
}

export function AffectedVersions({ tools }: { tools: AlertDetail["tools"] }) {
  const byName = new Map<string, Set<string>>();
  for (const product of tools.flatMap(({ affected }) => affected)) {
    const name = product.package ? `${product.package} in ${product.name}` : product.name;
    const ranges = byName.get(name) ?? new Set();
    for (const range of describeAffected(product)) ranges.add(range);
    byName.set(name, ranges);
  }
  const groups = [...byName].map(([name, ranges]) => ({ name, ranges: [...ranges] }));
  const fixed = [...new Set(tools.flatMap(({ affected }) => affected.flatMap((product) => product.fixed)))];
  const only = groups.length === 1 ? groups[0].name.toLowerCase() : "";
  const named = groups.length > 1 || !tools.some(({ id }) => only === getTool(id)?.name.toLowerCase());
  const rest = groups.slice(SHOWN);

  return (
    <>
      <div>
        <dt className="text-[13px] text-ink-3">Affected versions</dt>
        <dd className="mt-1">
          <GroupList groups={groups.slice(0, SHOWN)} named={named} />
          {rest.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-[13px] text-ink-2 hover:text-ink">
                Show {rest.length} more
              </summary>
              <div className="mt-2">
                <GroupList groups={rest} named />
              </div>
            </details>
          )}
        </dd>
      </div>
      {/* With several products, it's clearer to read each one's range above. */}
      {groups.length === 1 && fixed.length > 0 && (
        <div>
          <dt className="text-[13px] text-ink-3">Fixed in</dt>
          <dd className="mt-1 break-words">{fixed.join(", ")}</dd>
        </div>
      )}
    </>
  );
}
