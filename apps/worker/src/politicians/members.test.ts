import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { matchMembers } from "./members";

// A slice of the public-domain congress-legislators list.
const list = JSON.parse(
  readFileSync(join(import.meta.dirname, "fixtures", "legislators-sample.json"), "utf8"),
);

describe("matchMembers", () => {
  it("finds House members by state, last name and district", () => {
    const m = matchMembers(
      [
        {
          memberKey: "house-ca-pelosi-nancy",
          chamber: "house",
          memberName: "Nancy Pelosi",
          state: "CA11",
        },
        {
          memberKey: "house-ar-hill-james-french",
          chamber: "house",
          memberName: "James French Hill",
          state: "AR02",
        },
        // Three Kellys in the House: the state and district pick the right one.
        {
          memberKey: "house-pa-kelly-mike",
          chamber: "house",
          memberName: "Mike Kelly",
          state: "PA16",
        },
        {
          memberKey: "house-ga-mccormick-richard-dean-dr",
          chamber: "house",
          memberName: "Richard Dean Dr McCormick",
          state: "GA07",
        },
      ],
      list,
    );
    expect(m.map((x) => [x.memberKey, x.party])).toEqual([
      ["house-ca-pelosi-nancy", "D"],
      ["house-ar-hill-james-french", "R"],
      ["house-pa-kelly-mike", "R"],
      ["house-ga-mccormick-richard-dean-dr", "R"],
    ]);
    expect(m[0]!.officialName).toBe("Nancy Pelosi");
  });

  it("finds senators by last name, using the first name to break ties", () => {
    const m = matchMembers(
      [
        { memberKey: "senate-paul-rand", chamber: "senate", memberName: "Rand Paul" },
        {
          memberKey: "senate-mccormick-david",
          chamber: "senate",
          memberName: "David H. McCormick",
        },
        { memberKey: "senate-kelly-mark", chamber: "senate", memberName: "Mark Kelly" },
        { memberKey: "senate-gone-someone", chamber: "senate", memberName: "Someone Gone" },
      ],
      list,
    );
    expect(m.map((x) => [x.memberKey, x.party, x.state])).toEqual([
      ["senate-paul-rand", "R", "KY"],
      ["senate-mccormick-david", "R", "PA"],
      ["senate-kelly-mark", "D", "AZ"],
    ]);
  });

  it("looks up people who have left Congress in the former-members list, recent ones only", () => {
    const former = [
      {
        id: { bioguide: "G000001" },
        name: { first: "Someone", last: "Gone" },
        terms: [
          { type: "sen", state: "OH", party: "Republican", start: "2019-01-03", end: "2025-01-03" },
        ],
      },
      // A namesake who served long ago is ignored.
      {
        id: { bioguide: "G000002" },
        name: { first: "Samuel", last: "Gone" },
        terms: [
          { type: "sen", state: "VA", party: "Whig", start: "1841-03-04", end: "1847-03-03" },
        ],
      },
    ] as const;
    const m = matchMembers(
      [
        { memberKey: "senate-paul-rand", chamber: "senate", memberName: "Rand Paul" },
        { memberKey: "senate-gone-someone", chamber: "senate", memberName: "Someone Gone" },
      ],
      list,
      former as never,
    );
    expect(m.map((x) => [x.memberKey, x.bioguide, x.state])).toEqual([
      ["senate-paul-rand", "P000603", "KY"],
      ["senate-gone-someone", "G000001", "OH"],
    ]);
  });
});
