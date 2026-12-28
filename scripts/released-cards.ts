/**
 * Which pre-release cards are released (for the ranked server, see strip-rc-databases.ts), made at most once a day:
 *   ts-node scripts/released-cards.ts <url of the stored list> <released-cards.json>
 *
 * The stored list is used as it is if it is of today (in Japan), or if this is no pipeline of master. Else a new one is
 * made. A card is released if one of these says so; the day must have come. (An official code alone says nothing: it may be
 * known before the release.)
 * 1. mycard/pre-release-codes has its official code, and mycard/ygopro-card-list that card's first release.
 * 2. Its database is named after a product on Konami's products page (PASO.cdb: paso): by the product's release date.
 * 3. For the databases that are no product: a pack of the last half year in the list of Konami's card database has a card of the same figures and of the Japanese
 *    name in the first line of the card's script, or in rc-specials/names.json for a card without one: by the pack's
 *    release date.
 * A released card stays released. If something cannot be read, the stored list is used and the next pipeline tries again.
 */
import fs from "node:fs";
import path from "node:path";
import initSqlJs from "sql.js";

/** The API, as the site's own /-/raw/ soon answers 429 */
const fileOfOurs = (project: string, file: string) =>
  `https://code.moenext.com/api/v4/projects/mycard%2F${project}/repository/files/${file}/raw?ref=master`;
const OFFICIAL_CODES_URL = fileOfOurs(
  "pre-release-codes",
  "official-codes.json",
);
const FIRST_RELEASES_URL = fileOfOurs("ygopro-card-list", "pack.db.sql");
const PRODUCTS_URL = "https://www.yugioh-card.com/japan/products/";
const DATABASE_URL = "https://www.db.yugioh-card.com/yugiohdb/";
const PACK_LIST_URL = `${DATABASE_URL}card_list.action?request_locale=ja`;
const PACK_URL = `${DATABASE_URL}card_search.action?request_locale=ja&ope=1&sess=1&rp=99999&pid=`;
const NAMES_FILE = "rc-specials/names.json";
const MIN_PRE_RELEASE_CODE = 100_000_000;
const TYPE_TOKEN = 0x4000;
/** Packs older than this are not read: a pre-release card is not in them */
const PACK_DAYS = 180;
/** A pack is read again every day until it is this old: its cards may not all be there on the first day */
const PACK_SETTLED_DAYS = 7;

/** A released pack: its day, and its cards, name -> figures */
export type Pack = { day: string; cards: Record<string, string> };

export type ReleasedCards = {
  /** The day it was made, in Japan */
  date: string;
  /** Codes whose official card is released */
  official: number[];
  /** Other released cards: code -> release */
  released: Record<string, string>;
  /** The packs read, by Konami's number */
  packs: Record<string, Pack>;
};

export type FetchText = (url: string) => Promise<string>;

export const dayInJapan = (time: number) =>
  new Date(time + 9 * 3600_000).toISOString().slice(0, 10);

const daysBetween = (from: string, to: string) =>
  (Date.parse(to) - Date.parse(from)) / 86_400_000;

const plainText = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

export const comparableName = (name: string) =>
  name.normalize("NFKC").replace(/\s/g, "");

/** The codes of the table whose official card has a first release by today in pack.db.sql */
export function officialReleased(
  table: Record<string, number>,
  sql: string,
  today: string,
): number[] {
  const days = new Map<number, string>();
  for (const [, code, day] of sql.matchAll(
    /^INSERT INTO pack VALUES\((\d+),.*'(\d{4}-\d{2}-\d{2})'\);\r?$/gm,
  )) {
    days.set(Number(code), day);
  }
  const codes = Object.keys(table).map(Number);
  if (!codes.length || codes.some((code) => !Number.isInteger(code))) {
    throw new Error("official-codes.json is not a table of codes");
  }
  if (!days.size) {
    throw new Error("pack.db.sql has no releases");
  }
  return codes.filter((code) => {
    const day = days.get(table[code]);
    return day !== undefined && day <= today;
  });
}

/** The products page: a product's page name (paso) -> its release date. A date without a day (3月下旬) is left out. */
export function productDays(page: string): Map<string, string> {
  const days = new Map<string, string>();
  for (const product of page.split(/\bp\[\d+\]=\{/).slice(1)) {
    const name = /"url":"([a-z0-9]+)"/.exec(product)?.[1];
    const day = /"release-date":"(\d{4})年(\d{1,2})月(\d{1,2})日/.exec(product);
    if (name && day) {
      const [, year, month, date] = day;
      days.set(
        name,
        [year, month.padStart(2, "0"), date.padStart(2, "0")].join("-"),
      );
    }
  }
  if (!days.size) {
    throw new Error("Konami's products page cannot be read");
  }
  return days;
}

/** The card database's list of packs: Konami's number -> release date */
export function packDays(page: string): Map<string, string> {
  const days = new Map<string, string>();
  for (const row of page.split(/<div class="t_row /).slice(1)) {
    const day = /<div class="time">\s*(\d{4})\/(\d\d)\/(\d\d)\s*</.exec(row);
    const pid = /[?&]pid=(\d+)/.exec(row);
    if (!day || !pid) {
      throw new Error("A pack in Konami's list that cannot be read");
    }
    days.set(pid[1], day.slice(1).join("-"));
  }
  if (!days.size) {
    throw new Error("Konami's list of packs cannot be read");
  }
  return days;
}

/** The Japanese name in a script's first line, or null */
export function nameOfScript(script: string): string | null {
  const name = /^﻿?\s*--+\s*(.+?)\s*$/.exec(script.split("\n", 1)[0])?.[1];
  return name ?? null;
}

const ATTRIBUTES: Record<number, string> = {
  0x1: "地属性",
  0x2: "水属性",
  0x4: "炎属性",
  0x8: "風属性",
  0x10: "光属性",
  0x20: "闇属性",
  0x40: "神属性",
};
const TYPE_SPELL = 0x2;
const TYPE_TRAP = 0x4;
const TYPE_LINK = 0x4000000;
const SPELL_TRAP_KINDS: [type: number, name: string][] = [
  [0x80, "儀式"],
  [0x10000, "速攻"],
  [0x20000, "永続"],
  [0x40000, "装備"],
  [0x80000, "フィールド"],
  [0x100000, "カウンター"],
];

export type CardRow = {
  /** The name of its database, in small letters: PASO.cdb -> paso */
  set: string;
  id: number;
  type: number;
  atk: number;
  def: number;
  level: number;
  attribute: number;
};

/**
 * What the database and Konami's site both have of a card, to tell a wrong name in a script. A monster: attribute; level,
 * rank or link rating; ATK; DEF. A Spell or Trap: which of the two, and its kind.
 */
export function figuresOf(card: CardRow): string {
  if (card.type & (TYPE_SPELL | TYPE_TRAP)) {
    const kind = SPELL_TRAP_KINDS.find(([type]) => card.type & type)?.[1];
    return [card.type & TYPE_SPELL ? "魔法" : "罠", kind ?? "通常"].join(" ");
  }
  const power = (value: number) => (value < 0 ? "?" : String(value));
  return [
    ATTRIBUTES[card.attribute] ?? "?",
    card.level & 0xff,
    power(card.atk),
    card.type & TYPE_LINK ? "-" : power(card.def),
  ].join(" ");
}

/** The same of a card on a pack's page */
function figuresOfListed(row: string): string {
  const read = (pattern: RegExp) => {
    const text = pattern.exec(row)?.[1];
    return text === undefined
      ? undefined
      : plainText(text).normalize("NFKC").trim();
  };
  const attribute = read(
    /class="box_card_attribute">([\s\S]*?<\/span>)\s*<\/span>/,
  );
  if (!attribute) {
    throw new Error("A card of Konami's without its attribute");
  }
  if (attribute === "魔法" || attribute === "罠") {
    const kind = read(/class="box_card_effect">([\s\S]*?<\/span>)\s*<\/span>/);
    return [attribute, kind ?? "通常"].join(" ");
  }
  const level = read(
    /class="box_card_(?:level_rank [^"]*|linkmarker)">([\s\S]*?<\/span>)\s*<\/span>/,
  );
  const atk = read(/class="atk_power">([\s\S]*?<\/span>)\s*<\/span>/);
  const def = read(/class="def_power">([\s\S]*?<\/span>)\s*<\/span>/);
  const lastWord = (text?: string) => text?.split(/\s+/).pop();
  return [attribute, ...[level, atk, def].map(lastWord)].join(" ");
}

/** The cards on a pack's page: comparable name -> figures; null if it is not open yet */
export function packCards(page: string): Record<string, string> | null {
  if (!page.includes('id="card_list"') && /\bComing Soon\b/.test(page)) {
    return null;
  }
  const cards: Record<string, string> = {};
  for (const row of page.split(/<div class="t_row\s+c_normal/).slice(1)) {
    const name = /<span class="card_name">([\s\S]*?)<\/span>/.exec(row);
    if (!name) {
      throw new Error("A card of Konami's without its name");
    }
    cards[comparableName(plainText(name[1]))] = figuresOfListed(row);
  }
  if (!Object.keys(cards).length) {
    throw new Error("A pack of Konami's without cards");
  }
  return cards;
}

export function parseReleasedCards(text: string): ReleasedCards {
  const list = JSON.parse(text) as ReleasedCards;
  const isObject = (value: unknown) =>
    typeof value === "object" && value !== null;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(list?.date) ||
    !Array.isArray(list.official) ||
    !isObject(list.released) ||
    !isObject(list.packs)
  ) {
    throw new Error("Not a list of released cards");
  }
  return list;
}

/** The packs of the last half year released by today, those read before as they were */
async function readPacks(
  before: Record<string, Pack>,
  today: string,
  fetchText: FetchText,
  log: (line: string) => void,
): Promise<Record<string, Pack>> {
  const packs: Record<string, Pack> = {};
  for (const [pid, day] of packDays(await fetchText(PACK_LIST_URL))) {
    const age = daysBetween(day, today);
    if (age < 0 || age > PACK_DAYS) {
      continue;
    }
    const known = before[pid];
    if (known && known.day === day && age > PACK_SETTLED_DAYS) {
      packs[pid] = known;
      continue;
    }
    const cards = packCards(await fetchText(PACK_URL + pid));
    if (cards) {
      packs[pid] = { day, cards };
    } else {
      log(
        `Pack ${pid} of ${day}: not open yet at Konami's, asked again tomorrow`,
      );
    }
  }
  return packs;
}

export async function makeReleasedCards(options: {
  cards: CardRow[];
  nameOf: (code: number) => string | null;
  previous: ReleasedCards | null;
  today: string;
  fetchText: FetchText;
  log: (line: string) => void;
}): Promise<ReleasedCards> {
  const { cards, nameOf, previous, today, fetchText, log } = options;
  const official = officialReleased(
    JSON.parse(await fetchText(OFFICIAL_CODES_URL)),
    await fetchText(FIRST_RELEASES_URL),
    today,
  );

  const products = productDays(await fetchText(PRODUCTS_URL));
  for (const set of new Set(cards.map((card) => card.set))) {
    log(
      `${set}: ${products.get(set) ?? "no product, its cards by their names"}`,
    );
  }
  const packs = await readPacks(previous?.packs ?? {}, today, fetchText, log);

  const known = new Set(official);
  const released: Record<string, string> = { ...previous?.released };
  for (const card of cards) {
    const code = card.id;
    if (known.has(code) || released[code]) {
      continue;
    }
    const productDay = products.get(card.set);
    if (productDay) {
      if (productDay <= today) {
        released[code] = productDay;
      }
      continue;
    }
    if (card.type & TYPE_TOKEN) {
      continue; // strip-rc-databases.ts keeps it with the card that makes it
    }
    const name = nameOf(code);
    if (!name) {
      log(`${code}: no script; its Japanese name is missing in ${NAMES_FILE}`);
      continue;
    }
    const listed = Object.values(packs)
      .filter((pack) => pack.cards[comparableName(name)] !== undefined)
      .sort((a, b) => (a.day < b.day ? -1 : 1))[0];
    if (!listed) {
      continue;
    }
    const figures = listed.cards[comparableName(name)];
    if (figures !== figuresOf(card)) {
      log(
        `${code} ${name}: here ${figuresOf(card)}, at Konami's ${figures}; is the name in its script right?`,
      );
      continue;
    }
    released[code] = listed.day;
    log(`${code} ${name}: released ${listed.day}`);
  }
  return { date: today, official, released, packs };
}

/** The list to use, and whether it is a new one, to be stored */
export async function currentReleasedCards(options: {
  readStored: () => Promise<ReleasedCards | null>;
  make: (previous: ReleasedCards | null) => Promise<ReleasedCards>;
  mayMake: boolean;
  today: string;
  log: (line: string) => void;
}): Promise<{ list: ReleasedCards; isNew: boolean }> {
  const { readStored, make, mayMake, today, log } = options;
  const stored = await readStored();
  if (stored && (stored.date === today || !mayMake)) {
    return { list: stored, isNew: false };
  }
  try {
    return { list: await make(stored), isNew: true };
  } catch (error) {
    if (!stored) {
      throw error;
    }
    log(`No new list, the one of ${stored.date} is used: ${error}`);
    return { list: stored, isNew: false };
  }
}

async function fetchOnce(url: string): Promise<Response> {
  return fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(60_000),
  });
}

/** The pre-release cards of this repository's databases, as merge_databases in .gitlab-ci.yml takes them */
async function readCards(): Promise<CardRow[]> {
  const SQL = await initSqlJs();
  const cards: CardRow[] = [];
  for (const file of fs.readdirSync(".").sort()) {
    if (!/\.cdb$/.test(file) || /^(test-|script-fix)/.test(file)) {
      continue;
    }
    const db = new SQL.Database(fs.readFileSync(file));
    const rows =
      db.exec(
        `SELECT id, type, atk, def, level, attribute FROM datas WHERE id >= ${MIN_PRE_RELEASE_CODE} ORDER BY id`,
      )[0]?.values ?? [];
    db.close();
    for (const row of rows) {
      const [id, type, atk, def, level, attribute] = row.map(Number);
      const set = file.slice(0, -".cdb".length).toLowerCase();
      cards.push({ set, id, type, atk, def, level, attribute });
    }
  }
  return cards;
}

async function main() {
  const [storedUrl, outputPath] = process.argv.slice(2);
  if (!outputPath) {
    throw new Error(
      "Usage: ts-node scripts/released-cards.ts <url of the stored list> <released-cards.json>",
    );
  }

  const cards = await readCards();
  const names: Record<string, string> = JSON.parse(
    fs.readFileSync(NAMES_FILE, "utf-8"),
  );
  const today = dayInJapan(Date.now());
  let requests = 0;
  const { list, isNew } = await currentReleasedCards({
    today,
    mayMake: process.env.CI_COMMIT_BRANCH === "master",
    log: console.log,
    readStored: async () => {
      const response = await fetchOnce(storedUrl);
      if (response.status === 404) {
        return null;
      }
      if (!response.ok) {
        throw new Error(`${storedUrl}: ${response.status}`);
      }
      return parseReleasedCards(await response.text());
    },
    make: (previous) =>
      makeReleasedCards({
        cards,
        nameOf: (code) => {
          const file = path.join("script", `c${code}.lua`);
          return fs.existsSync(file)
            ? nameOfScript(fs.readFileSync(file, "utf-8"))
            : (names[code] ?? null);
        },
        previous,
        today,
        log: console.log,
        fetchText: async (url) => {
          if (requests++) {
            await new Promise((resolve) => setTimeout(resolve, 1000));
          }
          const response = await fetchOnce(url);
          if (!response.ok) {
            throw new Error(`${url}: ${response.status}`);
          }
          return response.text();
        },
      }),
  });

  fs.writeFileSync(outputPath, JSON.stringify(list) + "\n");
  if (isNew) {
    fs.writeFileSync(`${outputPath}.new`, "");
  }
  console.log(
    `${isNew ? "New list" : "Stored list"} of ${list.date}: ${list.official.length} cards whose official card is released, ` +
      `${Object.keys(list.released).length} others released; ${requests} pages read`,
  );
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
