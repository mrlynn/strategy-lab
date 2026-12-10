"use client";

export function MobileDocPicker({
  current,
  groups,
}: {
  current: string;
  groups: { section: string; docs: { slug: string; title: string }[] }[];
}) {
  return (
    <select
      aria-label="Jump to a guide"
      value={current}
      onChange={(e) => {
        window.location.href = e.target.value ? `/docs/${e.target.value}/` : "/docs/";
      }}
    >
      <option value="">All guides</option>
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
