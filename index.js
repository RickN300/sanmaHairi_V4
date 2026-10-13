const tileTypes = [
  
  ...Array.from(
    { length: 9 },
    (_, index) => `${index + 1}m`,
  ),
  
  ...Array.from(
    { length: 9 },
    (_, index) => `${index + 1}p`,
  ),
  
  ...Array.from(
    { length: 9 },
    (_, index) => `${index + 1}s`,
  ),
  
  ...Array.from(
    { length: 7 },
    (_, index) => `${index + 1}z`,
  ),
  
];

const displayMap = {
  m: "萬",
  p: "筒",
  s: "索",
  z: "",
};

const gameState = {
  hand: [],
  drawnTile: null,
  wall: [],
  history: [],
};

/*

* ==========================================
* 解析モード
* ==========================================
*
* standard
* 通常形のみ
*
* all
* 通常形 + 七対子 + 国士無双
*/
let analysisMode = "standard";

const handTiles =
document.getElementById("handTiles");

const candidateList =
document.getElementById("candidateList");

const historyElement =
document.getElementById("history");

const candidateToggle =
document.getElementById("candidateToggle");

const analysisWorker =
new Worker("shanten-worker.js");

let latestAnalysisRequestId = 0;

/*

* ==========================================
* 三麻用の牌山を生成
* ==========================================
*/
function sanmaWall() {
  
  const usable = tileTypes.filter(
    tile =>
      tile[1] !== "m" ||
    tile[0] === "1" ||
    tile[0] === "9",
  );
  
  return usable
  .flatMap(tile => Array(4).fill(tile))
  .sort(() => Math.random() - 0.5);
}

/*

* ==========================================
* 牌の表示文字列
* ==========================================
*/
function formatTile(tile) {
  
  if (!tile) {
    return "?";
  }
  
  return tile.endsWith("z")
  ? "東南西北白發中"[Number(tile[0]) - 1]
  : `${tile[0]}${displayMap[tile[1]]}`;
}

/*

* ==========================================
* 牌のCSSクラス
* ==========================================
*/
function tileClass(tile) {
  
  if (!tile) {
    return "";
  }
  
  return tile[1] === "s"
  ? "souzu"
  : tile[1] === "z"
  ? "honor"
  : tile[1] === "m"
  ? "manzu"
  : "pinzu";
}

/*

* ==========================================
* 牌画像のSprite設定
* ==========================================
*/
function spriteStyle(tile) {
  
  if (!tile) {
    return "";
  }
  
  const suit = tile[1];
  
  if (suit === "z") {
    
    const number = Number(tile[0]);
    
    return number <= 4
    ? `background-image:url('paiImage/ma-jan4_sufonpai.png');background-position:${((number - 1) / 3) * 100}% center;background-size:400% 100%`
    : `background-image:url('paiImage/ma-jan5_sangenpai.png');background-position:${((number - 5) / 2) * 100}% center;background-size:300% 100%`;
    
  }
  
  const image =
`paiImage/ma-jan${suit === "m" ? 1 : suit === "p" ? 2 : 3}_${suit === "m" ? "manzu" : suit === "p" ? "pinzu" : "souzu"}.png`;
  
  return `background-image:url('${image}');background-position:${((Number(tile[0]) - 1) / 8) * 100}% center;background-size:900% 100%`;
}

/*

* ==========================================
* 牌HTML
* ==========================================
*/
function renderTile(
  tile,
  index,
  mini = false,
  additionalClass = "",
) {
  
  return `<span class="${mini ? "mini-tile" : "tile"} ${tileClass(tile)} image-tile ${additionalClass}" style="${spriteStyle(tile)}" data-index="${index}" role="img" aria-label="${formatTile(tile)}"></span>`;
}

/*

* ==========================================
* 画面描画
* ==========================================
*/
function render() {
  
  handTiles.innerHTML =
  gameState.hand
  .map(
    (tile, index) =>
      renderTile(tile, index),
  )
  .join("") +
  
  
  (
    gameState.drawnTile
    ? renderTile(
      gameState.drawnTile,
      gameState.hand.length,
      false,
      "drawn-tile",
    )
    : ""
  );
  
  
  handTiles
  .querySelectorAll(
".tile:not(.drawn-tile)",
  )
  .forEach(element =>
    
    
    element.addEventListener(
      "click",
      () =>
        discardAndDraw(
        Number(element.dataset.index),
      ),
    ),
    
  );
  
  handTiles
  .querySelector(".drawn-tile")
  ?.addEventListener(
"click",
    discardDrawnTile,
  );
  
  document.getElementById(
"handCount",
  ).textContent =
`${gameState.hand.length + (gameState.drawnTile ? 1 : 0)}枚`;
  
  document.getElementById(
"wallCount",
  ).textContent =
  gameState.wall.length;
  
  historyElement.value =
  gameState.history.join("\n");
}

/*

* ==========================================
* 初期配牌
* ==========================================
*/
function makeOpeningHand() {
  
  gameState.wall =
  sanmaWall();
  
  gameState.hand =
  gameState.wall
  .splice(0, 13)
  .sort(tileSort);
  
  gameState.drawnTile =
  gameState.wall.pop() || null;
  
  gameState.history = [
"配牌を自動生成しました",
`初回ツモ: ${formatTile(gameState.drawnTile)}`,
  ];
  
  document.getElementById(
"status",
  ).textContent =
"三麻・14枚で牌を選択してください";
  
  showCandidates();
  
  render();
}

/*

* ==========================================
* 手牌を除いた牌山を作る
* ==========================================
*/
function createWallWithoutHand(hand) {
  
  const remainingWall =
  sanmaWall();
  
  hand.forEach(tile => {
    
    
    const tileIndex =
    remainingWall.indexOf(tile);
    
    if (tileIndex !== -1) {
      remainingWall.splice(
        tileIndex,
        1,
      );
    }
    
    
  });
  
  return remainingWall;
}

/*

* ==========================================
* 牌のソート
* ==========================================
*/
function tileSort(first, second) {
  
  return (
    tileTypes.indexOf(first) -
    tileTypes.indexOf(second)
  );
}

/*

* ==========================================
* 解析結果の表示
* ==========================================
*/
function renderAnalysisResult(analysis) {
  
  if (analysis.isAgari) {
    
    let agariText =
    "和了";
    
    let agariDescription =
    "完成形です";
    
    /*
    * モードによって説明を変える
    */
    if (analysisMode === "standard") {
      
      agariDescription =
      "4面子1雀頭の完成形です";
      
    } else {
      
      agariDescription =
      "通常形・七対子・国士無双のいずれかの完成形です";
    }
    
    candidateList.innerHTML =
    `<div class="agari-message">
    <strong>${agariText}</strong>
    <span>${agariDescription}</span>
  </div>`;
    
    document.getElementById(
      "status",
    ).textContent =
    "和了形です";
    
    return;
    
  }
  
  document.getElementById(
"status",
  ).textContent =
  analysisMode === "all"
  ? "特殊形込みで解析完了"
  : "標準形で解析完了";
  
  const candidates =
  analysis.candidates;
  
  candidateList.innerHTML =
  candidates
  
  
  .map((candidate, index) => {
    
    const accepted = [
      ...candidate.improving,
      ...candidate.winning,
    ];
    
    
    return `
      <div class="candidate">
    
        <span class="discard-label">
          打
          ${renderTile(
    candidate.discarded,
    index,
    true,
  )}
        </span>
  
        <span>受 [</span>
  
        <span class="acceptance">
          ${
  accepted
  .map(
    (item, itemIndex) =>
      `${renderTile(
      item.tile,
      itemIndex,
      true,
    )}
                  <small class="tile-count">
                    ×${item.count}
                  </small>`,
  )
  .join("") ||
  "なし"
}
        </span>

        <span>]</span>

        <span class="ukeire-total">
          ${candidate.total}枚
        </span>

        <span class="shanten">
          <strong>
            ${
candidate.shanten <= 0
? "聴牌"
: `${candidate.shanten}向聴`
}
          </strong>
        </span>

      </div>
    `;
})
.join("");


}

/*

* ==========================================
* 解析モード表示
* ==========================================
*/
function showCandidates() {
  
  const analysisModeLabel =
  document.getElementById(
"analysisModeLabel",
  );
  
  const modeToggle =
  document.getElementById(
"standardLink",
  );
  
  const isAllMode =
  analysisMode === "all";
  
  /*
  
  * ラベル
  */
  analysisModeLabel.textContent =
  isAllMode
  ? "現在：特殊形込み"
  : "現在：標準形のみ";
  
  /*
  
  * CSSクラス
  *
  * kan-modeはもう使わない
  */
  analysisModeLabel.classList.toggle(
    "all-mode",
    isAllMode,
  );
  
  /*
  
  * 切り替えリンク
  */
  modeToggle.textContent =
  isAllMode
  ? "標準形のみに戻す"
  : "七対子・国士無双も含める";
  
  modeToggle.setAttribute(
"aria-label",
    isAllMode
    ? "標準形のみに戻す"
    : "七対子・国士無双を含める",
  );
  
  const fourteenTiles = [
    ...gameState.hand,
    ...(
      gameState.drawnTile
      ? [gameState.drawnTile]
      : []
    ),
  ];
  
  if (fourteenTiles.length === 0) {
    candidateList.innerHTML =
    `<div class="empty-result">
    牌を選択すると候補を表示します
  </div>`;
    
    return;
  }
  
  const requestId =
  ++latestAnalysisRequestId;
  
  document.getElementById(
"status",
  ).textContent =
"牌理を計算中…";
  
  /*
  
  * ukeire.js の新しいAPIに合わせる
  */
  analysisWorker.postMessage({
    
    
    requestId,
    
    
    
    hand: fourteenTiles,
    
    wall: gameState.wall,
    
    tileTypes,
    
    options: {
      shantenMode: analysisMode,
    },
    
    
  });
}

/*

* ==========================================
* Workerから解析結果を受信
* ==========================================
*/
analysisWorker.addEventListener(
  "message",
  event => {
    
    if (
      event.data.requestId !==
      latestAnalysisRequestId
    ) {
      return;
    }
    
    renderAnalysisResult(
      event.data.analysis,
    );
  },
);

analysisWorker.addEventListener(
"error",
  () => {
    
    
    document.getElementById(
      "status",
    ).textContent =
    "牌理計算に失敗しました";
    
    
  },
);

/*

* ==========================================
* 手牌から打牌してツモ
* ==========================================
*/
function discardAndDraw(index) {
  
  /*
  
  * ツモ牌を手牌へ入れる
  */
  if (gameState.drawnTile) {
    gameState.hand.push(
      gameState.drawnTile,
    );
  }
  
  const discardedTile =
  gameState.hand.splice(
    index,
    1,
  )[0];
  
  gameState.drawnTile =
  gameState.wall.pop() || null;
  
  gameState.hand.sort(
    tileSort,
  );
  
  gameState.history.unshift(
`打牌: ${formatTile(discardedTile)} → ツモ: ${formatTile(gameState.drawnTile)}（残り${gameState.wall.length}枚）`,
  );
  
  document.getElementById(
"status",
  ).textContent =
`${formatTile(discardedTile)} を捨てて ${formatTile(gameState.drawnTile)} をツモりました`;
  
  showCandidates();
  
  render();
}

/*

* ==========================================
* ツモ切り
* ==========================================
*/
function discardDrawnTile() {
  
  if (!gameState.drawnTile) {
    return;
  }
  
  const discardedTile =
  gameState.drawnTile;
  
  gameState.drawnTile =
  gameState.wall.pop() || null;
  
  gameState.history.unshift(
`ツモ切り: ${formatTile(discardedTile)} → ツモ: ${formatTile(gameState.drawnTile)}（残り${gameState.wall.length}枚）`,
  );
  
  document.getElementById(
"status",
  ).textContent =
`${formatTile(discardedTile)} をツモ切りしました`;
  
  showCandidates();
  
  render();
}

/*

* ==========================================
* 手牌文字列を適用
* ==========================================
*/
function applyTextHand() {
  
  const input =
  document
  .getElementById("handInput")
  .value
  .trim();
  
  const hand =
  parseHandText(input);
  
  if (
    !isValidSanmaHand(
      input,
      hand,
    )
  ) {
    
    
    document.getElementById(
      "status",
    ).textContent =
    "13枚の三麻用手牌を入力してください（同じ牌は4枚まで）";
    
    return;
    
    
  }
  
  /*
  
  * 入力済み牌を山から除外
  */
  gameState.wall =
  createWallWithoutHand(
    hand,
  );
  
  gameState.hand =
  hand.sort(tileSort);
  
  gameState.drawnTile =
  gameState.wall.pop() || null;
  
  gameState.history.unshift(
`手牌を入力: ${input}`,
`ツモ: ${formatTile(gameState.drawnTile)}`,
  );
  
  showCandidates();
  
  render();
}

/*

* ==========================================
* 手牌文字列を牌配列に変換
* ==========================================
*/
function parseHandText(handText) {
  
  if (
    !/^(?:[0-9]+[mpsz])*$/.test(
      handText,
    )
  ) {
    return [];
  }
  
  const groupedTiles =
  handText.match(
/([0-9]+)([mpsz])/g,
  ) || [];
  
  return groupedTiles.flatMap(
    group => {
      
      
      const suit =
      group.at(-1);
      
      
      return group
      .slice(0, -1)
      .split("")
      .map(
        number =>
          `${number}${suit}`,
      );
    },
    
    
  );
}

/*

* ==========================================
* 三麻で使用できる牌か
* ==========================================
*/
function isUsableSanmaTile(tile) {
  
  return (
    tile[1] !== "m" ||
    tile[0] === "1" ||
    tile[0] === "9"
  );
}

/*
 * ==========================================
 * 手牌文字列を適用
 * ==========================================
 */
function applyTextHand() {
  const input = document
    .getElementById("handInput")
    .value
    .trim();

  const hand = parseHandText(input);

  // 13枚または14枚の入力を検証する
  if (!isValidSanmaHand(input, hand)) {
    document.getElementById("status").textContent =
      "13枚または14枚の三麻用手牌を入力してください（同じ牌は4枚まで）。";

    return;
  }

  /*
   * 入力された牌を牌山から除外する
   * 14枚入力の場合はツモ牌も除外する
   */
  gameState.wall = createWallWithoutHand(hand);

  if (hand.length === 14) {
    /*
     * 14枚入力：
     * 先頭13枚を手牌、最後の1枚をツモ牌にする
     */
    gameState.hand = hand
      .slice(0, 13)
      .sort(tileSort);

    gameState.drawnTile = hand[13];
  } else {
    /*
     * 13枚入力：
     * 従来どおり、牌山からツモ牌を取得する
     */
    gameState.hand = [...hand].sort(tileSort);

    gameState.drawnTile =
      gameState.wall.pop() || null;
  }

  gameState.history.unshift(
    `手牌を入力: ${input}`,
    `ツモ: ${formatTile(gameState.drawnTile)}`,
  );

  showCandidates();
  render();
}


  /*
  * ==========================================
  * 手牌入力の妥当性チェック
  * ==========================================
  */
  function isValidSanmaHand(handText, hand) {
    const tileCounts = Object.fromEntries(
      tileTypes.map((tile) => [tile, 0]),
    );

    hand.forEach((tile) => {
      if (tileCounts[tile] !== undefined) {
        tileCounts[tile] += 1;
      }
    });

    return (
      handText.length > 0 &&
      (hand.length === 13 || hand.length === 14) &&
      hand.every(
        (tile) =>
          tileTypes.includes(tile) &&
          isUsableSanmaTile(tile),
      ) &&
      Object.values(tileCounts).every(
        (count) => count <= 4,
      )
    );
  }

/*

* ==========================================
* イベント
* ==========================================
*/
document
.getElementById("newGame")
.addEventListener(
  "click",
  makeOpeningHand,
);

document
.getElementById("resetButton")
.addEventListener(
"click",
  makeOpeningHand,
);

document
.getElementById("applyHand")
.addEventListener(
"click",
  applyTextHand,
);

/*

* 候補表示の開閉
*/
candidateToggle.addEventListener(
  "click",
  () => {
    
    const isExpanded =
    candidateToggle.getAttribute(
      "aria-expanded",
    ) === "true";
    
    candidateToggle.setAttribute(
      "aria-expanded",
      String(!isExpanded),
    );
    
    candidateList.hidden =
    isExpanded;
    
    candidateToggle
    .querySelector("span")
    .textContent =
    isExpanded
    ? "▼"
    : "▲";
  },
);

/*

* ==========================================
* 標準形 / 特殊形込み 切り替え
* ==========================================
*/
document
.getElementById("standardLink")
.addEventListener(
  "click",
  event => {
    
    event.preventDefault();
    
    /*
    * standard ⇔ all
    */
    analysisMode =
    analysisMode === "standard"
    ? "all"
    : "standard";
    
    showCandidates();
  },
);

/*

* ==========================================
* 起動
* ==========================================
*/
makeOpeningHand();
