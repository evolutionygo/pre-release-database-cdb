import {
  CardRow,
  comparableName,
  currentReleasedCards,
  dayInJapan,
  figuresOf,
  makeReleasedCards,
  nameOfScript,
  officialReleased,
  packCards,
  packDays,
  productDays,
  ReleasedCards,
} from "../scripts/released-cards";

const span = (name: string, text: string) =>
  `<span class="${name}">\n <img alt="x" title="y">\n <span> ${text} </span>\n</span>`;

const monster = (
  attribute: string,
  level: [name: string, text: string],
  atk: string,
  def: string,
) =>
  span("box_card_attribute", attribute) +
  span(...level) +
  `<div class="atkdef">${span("atk_power", `攻撃力 ${atk}`)}${span("def_power", `守備力 ${def}`)}</div>`;

const LEVEL_4 = monster(
  "闇属性",
  ["box_card_level_rank level", "レベル 4"],
  "1800",
  "1200",
);

const packPage = (...cards: [name: string, spec?: string][]) =>
  cards
    .map(
      ([name, spec = LEVEL_4]) =>
        `<div class="t_row c_normal open"><span class="card_name">\n ${name} \n</span>${spec}</div>`,
    )
    .join("");

const COMING_SOON = '<div id="article_body"><p>Coming Soon</p></div>';

const packList = (packs: Record<string, string>) =>
  Object.entries(packs)
    .map(
      ([pid, day]) =>
        `<div class="t_row packc1  new_p"><div class="time">\n ${day.replace(/-/g, "/")}\n </div><input value="/yugiohdb/card_search.action?ope=1&sess=1&pid=${pid}&rp=99999"></div>`,
    )
    .join("");

const productsPage = `var p = {};

p[1]={"id":"cg1","title":"A","release-date":"2027年3月下旬","soon":"none","limited":'none',"url":"soon"};
p[2]={"id":"cg2","title":"B","release-date":"2027年1月23日(土)","limited":'ots',"url":"paso","detail":"page"};
p[3]={"id":"cg3","title":"C","release-date":"2026年12月5日(土)","limited":'none',"url":"ch03","detail":"page"};
p[4]={"id":"cg4","title":"D","release-date":"2026年12月5日(土)","limited":'none',"url":"#cg4","detail":"modal"};
p[5]={"id":"cg5","title":"E","release-date":"2026年12月28日(月)","limited":'none',"url":"day","detail":"page"};
`;

const firstReleases = [
  "BEGIN TRANSACTION;",
  "INSERT INTO pack VALUES(1,'A-JP001','it''s, (A)','SR,SE','2026-12-28');",
  "INSERT INTO pack VALUES(23,'PASO-JP001','B','N','2027-01-23');",
  "COMMIT;",
  "",
].join("\r\n");

const row = (fields: Partial<CardRow>): CardRow => ({
  set: "etc",
  id: 100000009,
  type: 0x21,
  atk: 1800,
  def: 1200,
  level: 4,
  attribute: 0x20,
  ...fields,
});

const list = (
  date: string,
  fields: Partial<ReleasedCards> = {},
): ReleasedCards => ({
  date,
  official: [100000001],
  released: {},
  packs: {},
  ...fields,
});

describe("released cards: reading", () => {
  it("takes the day in Japan", () => {
    expect(dayInJapan(Date.parse("2026-12-27T14:59:59Z"))).toBe("2026-12-27");
    expect(dayInJapan(Date.parse("2026-12-27T15:00:00Z"))).toBe("2026-12-28");
  });

  it("takes an official code only with a release that has come", () => {
    const table = { 100000001: 1, 100000004: 4, 100000023: 23 };
    expect(officialReleased(table, firstReleases, "2026-12-27")).toEqual([]);
    expect(officialReleased(table, firstReleases, "2026-12-28")).toEqual([
      100000001,
    ]);
    expect(officialReleased(table, firstReleases, "2027-01-23")).toEqual([
      100000001, 100000023,
    ]);
    expect(() => officialReleased(table, "", "2026-12-28")).toThrow();
    expect(() => officialReleased({}, firstReleases, "2026-12-28")).toThrow();
  });

  it("reads the products that have a page and a day", () => {
    expect([...productDays(productsPage)]).toEqual([
      ["paso", "2027-01-23"],
      ["ch03", "2026-12-05"],
      ["day", "2026-12-28"],
    ]);
    expect(() => productDays("<html></html>")).toThrow();
  });

  it("reads the list of packs", () => {
    expect([...packDays(packList({ 12: "2026-12-19" }))]).toEqual([
      ["12", "2026-12-19"],
    ]);
    expect(() => packDays("<html></html>")).toThrow();
    expect(() => packDays('<div class="t_row x">pid=1</div>')).toThrow();
  });

  it("reads the name in a script's first line", () => {
    expect(nameOfScript("--黒犬獣バウ\r\nlocal s=1")).toBe("黒犬獣バウ");
    expect(nameOfScript("﻿-- Ａ Ｂ \nx")).toBe("Ａ Ｂ");
    expect(nameOfScript("local s,id,o=GetID()\n--名前")).toBeNull();
  });

  it("compares names in any width", () => {
    const cards = packCards(packPage(["Ａ＆Ｂ"], ["A&amp;Bの者"]));
    expect(Object.keys(cards!)).toEqual(["A&B", "A&Bの者"]);
    expect(comparableName("Ａ ＆ B")).toBe("A&B");
    expect(() => packCards("<html></html>")).toThrow();
  });

  it("tells a pack that is not open from a page it cannot read", () => {
    expect(packCards(COMING_SOON)).toBeNull();
    expect(() =>
      packCards(`<div id="card_list"></div>${COMING_SOON}`),
    ).toThrow();
  });

  it.each<[string, Partial<CardRow>, string]>([
    ["a monster", {}, LEVEL_4],
    [
      "a Pendulum Monster of ATK ?",
      { type: 0x1000021, level: 0x01010007, atk: -2, def: 0 },
      monster("闇属性", ["box_card_level_rank level", "レベル 7"], "?", "0"),
    ],
    [
      "an Xyz Monster",
      { type: 0x800021, level: 4 },
      monster(
        "闇属性",
        ["box_card_level_rank rank", "ランク 4"],
        "1800",
        "1200",
      ),
    ],
    [
      "a Link Monster",
      { type: 0x4000021, level: 3, def: 133, attribute: 0x10 },
      monster("光属性", ["box_card_linkmarker", "リンク 3"], "1800", "-"),
    ],
    ["a Normal Spell", { type: 0x2 }, span("box_card_attribute", "魔法")],
    [
      "a Quick-Play Spell",
      { type: 0x10002 },
      span("box_card_attribute", "魔法") + span("box_card_effect", "速攻"),
    ],
    [
      "a Counter Trap",
      { type: 0x100004 },
      span("box_card_attribute", "罠") + span("box_card_effect", "カウンター"),
    ],
  ])("has the figures of %s alike on both sides", (_, fields, spec) => {
    expect(packCards(packPage(["名", spec]))).toEqual({
      名: figuresOf(row(fields)),
    });
  });

  it("tells figures apart", () => {
    const all: Partial<CardRow>[] = [
      {},
      { atk: 1700 },
      { def: 0 },
      { level: 5 },
      { attribute: 0x10 },
      { type: 0x2 },
      { type: 0x4 },
      { type: 0x20002 },
      { type: 0x20004 },
    ];
    expect(new Set(all.map((x) => figuresOf(row(x)))).size).toBe(all.length);
  });
});

describe("released cards: a new list", () => {
  const names: Record<number, string | null> = {
    100000001: "表にある",
    100000002: "発売済み",
    100000003: "明日発売",
    100000004: "未掲載",
    100000005: null,
    100000006: "別のカードの名前",
    100000007: "前からの",
    100000008: "本日発売",
    100000009: "昔のカード",
  };
  const days = {
    1: "2026-12-05",
    2: "2026-12-19",
    3: "2026-12-29",
    4: "2026-12-28",
    5: "2005-01-01",
    6: "2026-12-21",
    7: "2026-12-28",
  };
  const pages: Record<string, string> = {
    1: packPage(["発売済み"]),
    2: packPage(
      ["発売済み"],
      ["別のカードの名前", span("box_card_attribute", "罠")],
    ),
    3: packPage(["明日発売"]),
    4: packPage(["本日発売"]),
    5: packPage(["昔のカード"]),
    6: packPage(["何か"]),
    7: COMING_SOON,
  };

  const make = async (packs: ReleasedCards["packs"] = {}) => {
    const read: string[] = [];
    const lines: string[] = [];
    const result = await makeReleasedCards({
      cards: [
        ...Object.keys(names).map((id) => row({ id: Number(id) })),
        row({ id: 100000020, set: "ch03", type: 0x11 }),
        row({ id: 100000021, set: "ch03", type: 0x4011 }),
        row({ id: 100000022, set: "day" }),
        row({ id: 100000023, set: "paso" }),
        row({ id: 100000024, type: 0x4011 }),
      ],
      nameOf: (code) => names[code] ?? null,
      previous: list("2026-12-27", {
        released: { "100000007": "2026-05-01" },
        packs,
      }),
      today: "2026-12-28",
      log: (line) => lines.push(line),
      fetchText: async (url) => {
        if (url.includes("/official-codes.json/")) {
          return '{"100000001":1,"100000004":4,"100000023":23}';
        }
        if (url.includes("/pack.db.sql/")) {
          return firstReleases;
        }
        if (url.endsWith("/products/")) {
          return productsPage;
        }
        if (url.includes("card_list.action")) {
          return packList(days);
        }
        const pid = new URL(url).searchParams.get("pid")!;
        read.push(pid);
        return pages[pid];
      },
    });
    return { result, read, lines };
  };

  it("has the cards released by today, and keeps the earlier ones", async () => {
    const { result } = await make();
    expect(result.date).toBe("2026-12-28");
    expect(result.official).toEqual([100000001]);
    expect(result.released).toEqual({
      "100000002": "2026-12-05",
      "100000007": "2026-05-01",
      "100000008": "2026-12-28",
      "100000020": "2026-12-05",
      "100000021": "2026-12-05",
      "100000022": "2026-12-28",
    });
  });

  it("reads no pack of the future or older than half a year", async () => {
    const { read, result } = await make();
    expect(read.sort()).toEqual(["1", "2", "4", "6", "7"]);
    // 7 is not open yet: the others count all the same, and it is asked again
    expect(Object.keys(result.packs)).toEqual(["1", "2", "4", "6"]);
  });

  it("reads a pack it has again only in its first week", async () => {
    const first = (await make()).result;
    const { read, result } = await make(first.packs);
    expect(read.sort()).toEqual(["4", "6", "7"]);
    expect(result).toEqual(first);
  });

  it("forgets old packs, not the cards released with them", async () => {
    const { result } = await make({ 5: { day: "2005-01-01", cards: {} } });
    expect(result.packs["5"]).toBeUndefined();
    expect(result.released["100000007"]).toBe("2026-05-01");
  });

  it("names the cards a person has to look at, and no others", async () => {
    const { lines } = await make();
    const about = lines.filter(
      (line) => /^1/.test(line) && !/: released /.test(line),
    );
    expect(about).toHaveLength(2);
    expect(about[0]).toMatch(/^100000005: no script/);
    expect(about[1]).toMatch(/^100000006 .*罠 通常/);
  });
});

describe("released cards: at most once a day", () => {
  const run = async (
    stored: ReleasedCards | null,
    mayMake: boolean,
    make = jest.fn(async () => list("2026-12-28")),
  ) => ({
    make,
    ...(await currentReleasedCards({
      readStored: async () => stored,
      make,
      mayMake,
      today: "2026-12-28",
      log: () => undefined,
    })),
  });

  it("uses today's list", async () => {
    const stored = list("2026-12-28", {
      released: { "100000002": "2026-12-19" },
    });
    const { list: used, isNew, make } = await run(stored, true);
    expect([used, isNew]).toEqual([stored, false]);
    expect(make).not.toHaveBeenCalled();
  });

  it("makes a new one on another day, on master only", async () => {
    expect((await run(list("2026-12-27"), true)).isNew).toBe(true);
    const branch = await run(list("2026-12-27"), false);
    expect(branch.list.date).toBe("2026-12-27");
    expect(branch.make).not.toHaveBeenCalled();
  });

  it("makes one if none is stored", async () => {
    expect((await run(null, false)).isNew).toBe(true);
  });

  it("uses the stored one if a new one cannot be made", async () => {
    const fails = jest.fn(async () => {
      throw new Error("503");
    });
    const { list: used, isNew } = await run(list("2026-12-27"), true, fails);
    expect([used.date, isNew]).toEqual(["2026-12-27", false]);
    await expect(run(null, true, fails)).rejects.toThrow("503");
  });
});
