import fs from "node:fs";
import path from "node:path";
import initSqlJs, { Database } from "sql.js";
import YGOProDeck from "ygopro-deck-encode";
import { parseReleasedCards } from "./released-cards";

const RELEASED_CARDS_FILE = "released-cards.json";
const OFFICIAL_ID_LIMIT = 100000000;
// 卡号差距不超过这个值才视为同一张卡的异画 alias；超出后只是规则同名，不能互相保留
const ALIAS_SAME_CARD_MAX_DISTANCE = 50;
const RC_SPECIALS_DIR = "rc-specials";

type CardRow = {
  id: number;
  alias: number;
};

type RcSpecialDeckIds = {
  ids: Set<number>;
  fileCount: number;
  skipped: boolean;
};

/** From released-cards.ts. Official ids need no entry: calculateKeptIds keeps them all. */
function readReleasedCardIds(): Set<number> {
  const list = parseReleasedCards(
    fs.readFileSync(RELEASED_CARDS_FILE, "utf-8"),
  );
  return new Set([...list.official, ...Object.keys(list.released).map(Number)]);
}

function readRcSpecialDeckIds(dirPath: string): RcSpecialDeckIds {
  if (!fs.existsSync(dirPath)) {
    return { ids: new Set<number>(), fileCount: 0, skipped: true };
  }

  if (!fs.statSync(dirPath).isDirectory()) {
    throw new Error(`${dirPath} exists but is not a directory`);
  }

  const ids = new Set<number>();
  const filePaths = fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(dirPath, entry.name))
    .sort();

  for (const filePath of filePaths) {
    const ydkString = fs.readFileSync(filePath, "utf-8");
    const deck = YGOProDeck.fromYdkString(ydkString);

    for (const id of [...deck.main, ...deck.extra, ...deck.side]) {
      ids.add(id);
    }
  }

  return { ids, fileCount: filePaths.length, skipped: false };
}

function applyRcSpecials(releasedIds: Set<number>): Set<number> {
  const includeDir = path.join(process.cwd(), RC_SPECIALS_DIR, "include");
  const excludeDir = path.join(process.cwd(), RC_SPECIALS_DIR, "exclude");
  const include = readRcSpecialDeckIds(includeDir);
  const exclude = readRcSpecialDeckIds(excludeDir);
  const adjustedReleasedIds = new Set(releasedIds);

  for (const id of include.ids) {
    adjustedReleasedIds.add(id);
  }

  for (const id of exclude.ids) {
    adjustedReleasedIds.delete(id);
  }

  const sharedIds = [...include.ids].filter((id) => exclude.ids.has(id));
  if (sharedIds.length > 0) {
    console.warn(
      `rc-specials has ${sharedIds.length} id(s) in both include and exclude; exclude was applied last`,
    );
  }

  const describe = (name: string, decks: RcSpecialDeckIds) =>
    decks.skipped
      ? `${name}: skipped`
      : `${name}: ${decks.ids.size} ids from ${decks.fileCount} file(s)`;

  console.log(
    `Applied rc-specials overrides (${describe(
      "include",
      include,
    )}; ${describe("exclude", exclude)}): ${adjustedReleasedIds.size} released ids`,
  );

  return adjustedReleasedIds;
}

function queryCards(db: Database): CardRow[] {
  const result = db.exec("SELECT id, alias FROM datas");
  const values = result[0]?.values ?? [];
  return values.map(([id, alias]) => ({
    id: Number(id),
    alias: Number(alias ?? 0),
  }));
}

function queryIds(db: Database, sql: string): number[] {
  const result = db.exec(sql);
  const values = result[0]?.values ?? [];
  return values.map(([id]) => Number(id));
}

function hundredsDigit(id: number): number {
  return Math.floor(id / 100) % 10;
}

function withoutHundredsDigit(id: number): number {
  return id - hundredsDigit(id) * 100;
}

function isAliasOfSameCard(id: number, alias: number): boolean {
  return alias !== 0 && Math.abs(id - alias) <= ALIAS_SAME_CARD_MAX_DISTANCE;
}

function calculateKeptIds(
  cards: CardRow[],
  releasedIds: Set<number>,
): Set<number> {
  const keptIds = new Set<number>();
  const cardsByVariantKey = new Map<number, CardRow[]>();
  const releasedVariantKeys = new Set<number>();

  for (const id of releasedIds) {
    if (hundredsDigit(id) === 0) {
      releasedVariantKeys.add(id);
    }
  }

  for (const card of cards) {
    if (card.id < OFFICIAL_ID_LIMIT || releasedIds.has(card.id)) {
      keptIds.add(card.id);
    }

    const variantKey = withoutHundredsDigit(card.id);
    const variantGroup = cardsByVariantKey.get(variantKey) ?? [];
    variantGroup.push(card);
    cardsByVariantKey.set(variantKey, variantGroup);
  }

  let changed = true;
  while (changed) {
    changed = false;
    const keptSnapshot = [...keptIds];

    for (const card of cards) {
      // 规则同名卡的 alias 常指向已发售正式卡，卡号差距很大，不能据此保留
      if (!isAliasOfSameCard(card.id, card.alias)) {
        continue;
      }

      const isAliasTargetKept =
        card.alias < OFFICIAL_ID_LIMIT ||
        releasedIds.has(card.alias) ||
        keptIds.has(card.alias);

      if (!keptIds.has(card.id) && isAliasTargetKept) {
        keptIds.add(card.id);
        changed = true;
      }
    }

    for (const card of cards) {
      if (
        !keptIds.has(card.id) &&
        releasedVariantKeys.has(withoutHundredsDigit(card.id))
      ) {
        keptIds.add(card.id);
        changed = true;
      }
    }

    for (const id of keptSnapshot) {
      if (hundredsDigit(id) !== 0) {
        continue;
      }

      for (const card of cardsByVariantKey.get(id) ?? []) {
        if (!keptIds.has(card.id)) {
          keptIds.add(card.id);
          changed = true;
        }
      }
    }
  }

  return keptIds;
}

function stripDatabase(dbPath: string, db: Database, releasedIds: Set<number>) {
  const cards = queryCards(db);
  const keptIds = calculateKeptIds(cards, releasedIds);
  const removedDataIds = cards
    .map((card) => card.id)
    .filter((id) => !keptIds.has(id));
  const removedTextIds = queryIds(db, "SELECT id FROM texts").filter(
    (id) => !keptIds.has(id),
  );

  const deleteData = db.prepare("DELETE FROM datas WHERE id = ?");
  for (const id of removedDataIds) {
    deleteData.run([id]);
  }
  deleteData.free();

  const deleteText = db.prepare("DELETE FROM texts WHERE id = ?");
  for (const id of removedTextIds) {
    deleteText.run([id]);
  }
  deleteText.free();

  fs.writeFileSync(dbPath, Buffer.from(db.export()));
  console.log(`${dbPath}: kept ${keptIds.size} of ${cards.length} cards`);
}

async function main() {
  const dbPaths = process.argv.slice(2);
  if (dbPaths.length === 0) {
    console.error(
      "Usage: ts-node scripts/strip-rc-databases.ts <database.cdb> [...]",
    );
    process.exit(1);
  }

  const releasedIds = readReleasedCardIds();
  console.log(
    `Loaded ${releasedIds.size} released card ids from ${RELEASED_CARDS_FILE}`,
  );
  const adjustedReleasedIds = applyRcSpecials(releasedIds);

  const sqlJsDistDir = path.dirname(require.resolve("sql.js/dist/sql-wasm.js"));
  const SQL = await initSqlJs({
    locateFile: (file) => path.join(sqlJsDistDir, file),
  });

  for (const dbPath of dbPaths) {
    const db = new SQL.Database(fs.readFileSync(dbPath));
    try {
      stripDatabase(dbPath, db, adjustedReleasedIds);
    } finally {
      db.close();
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
