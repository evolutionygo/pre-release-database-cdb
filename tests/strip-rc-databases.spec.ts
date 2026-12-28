import { calculateKeptIds, CardRow } from "../scripts/strip-rc-databases";

const card = (id: number, fields: Partial<CardRow> = {}): CardRow => ({
  id,
  alias: 0,
  type: 0x21,
  ...fields,
});
const TOKEN = { type: 0x4011 };
const kept = (cards: CardRow[], ...released: number[]) =>
  [...calculateKeptIds(cards, new Set(released))].sort();

describe("cards kept for the ranked server", () => {
  it("keeps official cards and released ones only", () => {
    expect(
      kept([card(46986414), card(100278001), card(101308001)], 100278001),
    ).toEqual([100278001, 46986414]);
  });

  it("does not keep a card for having the name of a released one", () => {
    // 毁灭之爆炎疾风弹: its name is treated as 毁灭之爆裂疾风弹, an official card
    expect(
      kept([card(17655904), card(101308069, { alias: 17655904 })]),
    ).toEqual([17655904]);
    expect(
      kept([card(100278001), card(101308069, { alias: 100278001 })], 100278001),
    ).toEqual([100278001]);
  });

  it("does not keep a card whose code only looks like a released one's", () => {
    // 26TP-JP101, released in April 2026, and 26TP-JP401 of January 2027
    expect(kept([card(100262401)], 100262001)).toEqual([]);
    expect(kept([card(100262001), card(100262401)], 100262001)).toEqual([
      100262001,
    ]);
  });

  it("keeps a token with the card that makes it, and no sooner", () => {
    const cards = [
      card(101308015),
      card(101308115, TOKEN),
      card(101308116, { ...TOKEN, alias: 101308115 }),
    ];
    expect(kept(cards)).toEqual([]);
    expect(kept(cards, 101308015)).toEqual([101308015, 101308115, 101308116]);
    expect(kept([cards[1]], 101308015)).toEqual([101308115]);
  });

  it("keeps another artwork with its card", () => {
    const cards = [card(101308001), card(101308002, { alias: 101308001 })];
    expect(kept(cards, 101308001)).toEqual([101308001, 101308002]);
  });
});
