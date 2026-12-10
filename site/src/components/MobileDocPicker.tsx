"use client";

export function MobileDocPicker({
  current,
  groups,
  base,
  allLabel,
}: {
  current: string;
  groups: { section: string; docs: { slug: string; title: string }[] }[];
  base: string;
  allLabel: string;
}) {
  return (
    <select
      aria-label="Jump to a page"
      value={current}
      onChange={(e) => {
        window.location.href = e.target.value ? `/${base}/${e.target.value}/` : `/${base}/`;
      }}
    >
      <option value="">{allLabel}</option>
      {groups.map((g) => (
        <optgroup key={g.section} label={g.section}>
          {g.docs.map((d) => (
            <option key={d.slug} value={d.slug}>
              {d.title}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
