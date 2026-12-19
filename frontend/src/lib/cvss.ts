const impact = { N: "None", L: "Low", H: "High" };

/** The CVSS metrics worth showing, by their name in v3 and v4 vectors. */
const metrics: { keys: string[]; label: string; values: Record<string, string> }[] = [
  { keys: ["AV"], label: "Attack vector", values: { N: "Network", A: "Adjacent network", L: "Local", P: "Physical" } },
  { keys: ["AC"], label: "Attack complexity", values: { L: "Low", H: "High" } },
  { keys: ["PR"], label: "Privileges required", values: { N: "None", L: "Low", H: "High" } },
  { keys: ["UI"], label: "User interaction", values: { N: "None", R: "Required", P: "Passive", A: "Active" } },
  { keys: ["C", "VC"], label: "Confidentiality impact", values: impact },
  { keys: ["I", "VI"], label: "Integrity impact", values: impact },
  { keys: ["A", "VA"], label: "Availability impact", values: impact },
];

/** Turns "CVSS:3.1/AV:N/AC:L/..." into its version and readable metrics. */
export function readCvssVector(vector: string) {
  const parts = new Map(vector.split("/").map((part) => part.split(":") as [string, string]));
  return {
    version: parts.get("CVSS") ?? "",
    metrics: metrics.flatMap(({ keys, label, values }) => {
      const code = keys.map((key) => parts.get(key)).find((value) => value !== undefined);
      return code && values[code] ? [{ label, value: values[code] }] : [];
    }),
  };
}
