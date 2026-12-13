const HAND_SIZE = 13;
const COPIES_PER_TILE = 4;
const tileTypes = ["m", "p", "s", "z"].flatMap((suit) =>
  Array.from({ length: suit === "z" ? 7 : 9 }, (_, i) => `${i + 1}${suit}`),
);
const sanmaTileTypes = Ukeire.getSanmaTileTypes(tileTypes);

const gameState = {
  hand: [],
  drawnTile: null,
  wall: [],
  discards: [],
};

const handInput = document.getElementById("handInput");
const handTiles = document.getElementById("handTiles");
const handCount = document.getElementById("handCount");
const wallCount = document.getElementById("wallCount");
const discardList = document.getElementById("history");
const statusElement = document.getElementById("status");
const candidateList = document.getElementById("candidateList");
const candidateToggle = document.getElementById("candidateToggle");
const analysisModeLabel = document.getElementById("analysisModeLabel");
const modeToggle = document.getElementById("standardLink");

const analysisWorker = new Worker("shanten-worker.js");
let analysisMode = "standard";
let latestAnalysisRequestId = 0;

// 牌山と手牌入力
function sanmaWall() {
  return sanmaTileTypes
    .flatMap((tile) => Array(COPIES_PER_TILE).fill(tile))
    .sort(() => Math.random() - 0.5);
}

function tileSort(first, second) {
  return tileTypes.indexOf(first) - tileTypes.indexOf(second);
}

function parseHandText(text) {
  if (!/^(?:[0-9]+[mpsz])+$/.test(text)) return [];

  const tiles = [];
  for (const [, ranks, suit] of text.matchAll(/([0-9]+)([mpsz])/g)) {
    for (const rank of ranks) tiles.push(rank + suit);
  }
  return tiles;
}

function isValidSanmaHand(hand) {
  if (hand.length !== HAND_SIZE && hand.length !== HAND_SIZE + 1) return false;

  const counts = new Map();
  for (const tile of hand) {
    if (!sanmaTileTypes.includes(tile)) return false;
    const count = (counts.get(tile) ?? 0) + 1;
    if (count > COPIES_PER_TILE) return false;
    counts.set(tile, count);
  }
  return true;
}

function createWallWithoutHand(hand) {
  const wall = sanmaWall();
  for (const tile of hand) {
    const index = wall.indexOf(tile);
    if (index !== -1) wall.splice(index, 1);
  }
  return wall;
}

// 配牌・打牌
function drawTile() {
  return gameState.wall.pop() ?? null;
}

function makeOpeningHand() {
  gameState.wall = sanmaWall();
  gameState.hand = gameState.wall.splice(0, HAND_SIZE).sort(tileSort);
  gameState.drawnTile = drawTile();
  gameState.discards = [];
  statusElement.textContent = "三麻・14枚で牌を選択してください";
  refreshHand();
}

function applyTextHand() {
  const input = handInput.value.trim();
  const hand = parseHandText(input);
  if (!isValidSanmaHand(hand)) {
    statusElement.textContent =
      "13枚または14枚の三麻用手牌を入力してください（同じ牌は4枚まで）。";
    return;
  }

  // 14枚入力時は並べ替え前の末尾がツモ牌。山からは入力分をすべて除く。
  gameState.wall = createWallWithoutHand(hand);
  gameState.hand = hand.slice(0, HAND_SIZE).sort(tileSort);
  gameState.drawnTile = hand[HAND_SIZE] ?? drawTile();
  gameState.discards = [];
  refreshHand();
}

function discardAndDraw(index) {
  const { hand, drawnTile, discards } = gameState;
  const isDrawnTile = index === hand.length;
  let discarded = drawnTile;

  if (!isDrawnTile) {
    [discarded] = hand.splice(index, 1);
    if (drawnTile) hand.push(drawnTile);
    hand.sort(tileSort);
  }

  gameState.drawnTile = drawTile();
  discards.push(discarded);
  const from = formatTile(discarded);
  const to = formatTile(gameState.drawnTile);
  statusElement.textContent = isDrawnTile
    ? `${from} をツモ切りしました`
    : `${from} を捨てて ${to} をツモりました`;
  refreshHand();
}

// 牌の表示
const suits = {
  m: { label: "萬", className: "manzu", image: "ma-jan1_manzu.png" },
  p: { label: "筒", className: "pinzu", image: "ma-jan2_pinzu.png" },
  s: { label: "索", className: "souzu", image: "ma-jan3_souzu.png" },
  z: { className: "honor" },
};

function formatTile(tile) {
  if (!tile) return "?";
  return tile[1] === "z"
    ? "東南西北白發中"[Number(tile[0]) - 1]
    : tile[0] + suits[tile[1]].label;
}

function spriteStyle(tile) {
  const rank = Number(tile[0]);
  const suit = tile[1];
  let image = suits[suit].image;
  let firstRank = 1;
  let columns = 9;

  // 風牌と三元牌は別の画像に収録されている。
  if (suit === "z") {
    const isWind = rank <= 4;
    image = isWind ? "ma-jan4_sufonpai.png" : "ma-jan5_sangenpai.png";
    firstRank = isWind ? 1 : 5;
    columns = isWind ? 4 : 3;
  }

  const position = ((rank - firstRank) / (columns - 1)) * 100;
  return `background-image:url('paiImage/${image}');background-position:${position}% center;background-size:${columns * 100}% 100%`;
}

function renderTile(tile, index, { mini = false, drawn = false } = {}) {
  const classes = [mini ? "mini-tile" : "tile", suits[tile[1]].className, "image-tile"];
  if (drawn) classes.push("drawn-tile");
  return `<span class="${classes.join(" ")}" style="${spriteStyle(tile)}"
    data-index="${index}" role="img" aria-label="${formatTile(tile)}"></span>`;
}

function refreshHand() {
  requestAnalysis();

  const { hand, drawnTile, wall, discards } = gameState;
  const tiles = hand.map((tile, index) => renderTile(tile, index));
  if (drawnTile) tiles.push(renderTile(drawnTile, hand.length, { drawn: true }));

  handTiles.innerHTML = tiles.join("");
  handCount.textContent = `${tiles.length}枚`;
  wallCount.textContent = wall.length;
  discardList.innerHTML = discards
    .map((tile, index) => `<li>${renderTile(tile, index)}</li>`)
    .join("");
}

// 解析結果
function renderAcceptedTile({ tile, count }, index) {
  return `${renderTile(tile, index, { mini: true })}
    <small class="tile-count">×${count}</small>`;
}

function renderCandidate(candidate, index) {
  const { discarded, improving, winning, total, shanten } = candidate;
  const accepted = [...improving, ...winning].map(renderAcceptedTile).join("");
  const shantenLabel = shanten <= 0 ? "聴牌" : `${shanten}向聴`;

  return `
    <div class="candidate">
      <span class="discard-label">打 ${renderTile(discarded, index, { mini: true })}</span>
      <span>受 [</span>
      <span class="acceptance">${accepted || "なし"}</span>
      <span>]</span>
      <span class="ukeire-total">${total}枚</span>
      <span class="shanten"><strong>${shantenLabel}</strong></span>
    </div>
  `;
}

function renderAnalysisResult({ isAgari, candidates }) {
  const includeSpecial = analysisMode === "all";
  if (isAgari) {
    const description = includeSpecial
      ? "通常形・七対子・国士無双のいずれかの完成形です"
      : "4面子1雀頭の完成形です";
    candidateList.innerHTML = `
      <div class="agari-message">
        <strong>和了</strong>
        <span>${description}</span>
      </div>`;
    statusElement.textContent = "和了形です";
    return;
  }

  statusElement.textContent = includeSpecial ? "特殊形込みで解析完了" : "標準形で解析完了";
  candidateList.innerHTML = candidates.map(renderCandidate).join("");
}

function renderAnalysisMode() {
  const includeSpecial = analysisMode === "all";
  analysisModeLabel.textContent = includeSpecial ? "現在：特殊形込み" : "現在：標準形のみ";
  analysisModeLabel.classList.toggle("all-mode", includeSpecial);
  modeToggle.textContent = includeSpecial ? "標準形のみに戻す" : "七対子・国士無双も含める";
  modeToggle.setAttribute(
    "aria-label",
    includeSpecial ? "標準形のみに戻す" : "七対子・国士無双を含める",
  );
}

// Web Worker との通信
function requestAnalysis() {
  const { hand, drawnTile, wall } = gameState;
  const tiles = drawnTile ? [...hand, drawnTile] : [...hand];
  if (tiles.length === 0) {
    candidateList.innerHTML = '<div class="empty-result">牌を選択すると候補を表示します</div>';
    return;
  }

  statusElement.textContent = "牌理を計算中…";
  analysisWorker.postMessage({
    requestId: ++latestAnalysisRequestId,
    hand: tiles,
    wall,
    tileTypes,
    options: { shantenMode: analysisMode },
  });
}

analysisWorker.addEventListener("message", ({ data }) => {
  // 連続して打牌やモード変更をした場合は、最後の依頼だけを反映する。
  if (data.requestId === latestAnalysisRequestId) renderAnalysisResult(data.analysis);
});

analysisWorker.addEventListener("error", () => {
  statusElement.textContent = "牌理計算に失敗しました";
});

// 再描画で牌の要素が入れ替わるため、クリックは親要素で受け取る。
handTiles.addEventListener("click", (event) => {
  const tile = event.target.closest(".tile");
  if (tile) discardAndDraw(Number(tile.dataset.index));
});

document.getElementById("newGame").addEventListener("click", makeOpeningHand);
document.getElementById("resetButton").addEventListener("click", makeOpeningHand);
document.getElementById("applyHand").addEventListener("click", applyTextHand);

candidateToggle.addEventListener("click", () => {
  const expanded = candidateToggle.getAttribute("aria-expanded") === "true";
  candidateToggle.setAttribute("aria-expanded", String(!expanded));
  candidateList.hidden = expanded;
  candidateToggle.querySelector("span").textContent = expanded ? "▼" : "▲";
});

modeToggle.addEventListener("click", (event) => {
  event.preventDefault();
  analysisMode = analysisMode === "standard" ? "all" : "standard";
  renderAnalysisMode();
  requestAnalysis();
});

renderAnalysisMode();
makeOpeningHand();
