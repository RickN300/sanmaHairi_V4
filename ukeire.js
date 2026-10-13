(() => {

  function createTileCounts(tileTypes, tiles) {
    const tileCounts = Object.fromEntries(
      tileTypes.map(tile => [tile, 0])
    );

    tiles.forEach(tile => {
      if (tileCounts[tile] !== undefined) {
        tileCounts[tile] += 1;
      }
    });

    return tileCounts;
  }

  /*
   * ==========================================
   * 通常形のシャンテン数
   * ==========================================
   *
   * 4面子 + 1雀頭を基本として、
   * 面子・搭子・雀頭の組み合わせを全探索する。
   *
   * カンは考慮しない。
   */
  function calculateStandardShanten(tileTypes, tiles) {

    const tileCounts = createTileCounts(tileTypes, tiles);

    let minimumShanten = 8;

    function searchTileCombinations(
      tileIndex,
      meldCount,
      incompleteGroupCount,
      pairCount,
    ) {

      // 面子は4つまで
      if (meldCount > 4) return;

      // 最終的に4面子にするために使える搭子数
      const usableIncompleteGroups = Math.min(
        incompleteGroupCount,
        Math.max(0, 4 - meldCount),
      );

      const currentShanten =
        8 -
        meldCount * 2 -
        usableIncompleteGroups -
        Math.min(pairCount, 1);

      if (currentShanten < minimumShanten) {
        minimumShanten = currentShanten;
      }

      // これ以上改善しない
      if (minimumShanten === -1) return;

      // 残っている最初の牌を探す
      while (
        tileIndex < tileTypes.length &&
        tileCounts[tileTypes[tileIndex]] === 0
      ) {
        tileIndex += 1;
      }

      // すべての牌を使い切った
      if (tileIndex >= tileTypes.length) {
        return;
      }

      const currentTile = tileTypes[tileIndex];

      /*
       * ① この牌を余らせる
       */
      tileCounts[currentTile] -= 1;

      searchTileCombinations(
        tileIndex,
        meldCount,
        incompleteGroupCount,
        pairCount,
      );

      tileCounts[currentTile] += 1;

      /*
       * ② 雀頭として使う
       */
      if (
        pairCount === 0 &&
        tileCounts[currentTile] >= 2
      ) {

        tileCounts[currentTile] -= 2;

        searchTileCombinations(
          tileIndex,
          meldCount,
          incompleteGroupCount,
          1,
        );

        tileCounts[currentTile] += 2;
      }

      /*
       * ③ 対子を搭子として使う
       *
       * 例:
       * 1144
       *
       * 11を雀頭にするだけでなく、
       * 44を搭子として扱うこともできる。
       */
      if (
        incompleteGroupCount < 4 - meldCount &&
        tileCounts[currentTile] >= 2
      ) {

        tileCounts[currentTile] -= 2;

        searchTileCombinations(
          tileIndex,
          meldCount,
          incompleteGroupCount + 1,
          pairCount,
        );

        tileCounts[currentTile] += 2;
      }

      /*
       * ④ 刻子
       */
      if (tileCounts[currentTile] >= 3) {

        tileCounts[currentTile] -= 3;

        searchTileCombinations(
          tileIndex,
          meldCount + 1,
          incompleteGroupCount,
          pairCount,
        );

        tileCounts[currentTile] += 3;
      }

      /*
       * 字牌はここから先の順子・搭子処理ができない。
       *
       * ただし「return」してはいけない。
       *
       * 元コードではここでreturnしていたため、
       * 字牌に到達すると残りの牌の探索まで終了してしまう。
       *
       * そのため、数牌の場合だけ順子・搭子を調べる。
       */
      if (currentTile[1] !== "z") {

        const number = Number(currentTile[0]);

        /*
         * ⑤ 順子
         *
         * 123
         * 234
         * ...
         * 789
         */
        if (number <= 7) {

          const nextTile =
            `${number + 1}${currentTile[1]}`;

          const tileAfterNext =
            `${number + 2}${currentTile[1]}`;

          if (
            tileCounts[nextTile] > 0 &&
            tileCounts[tileAfterNext] > 0
          ) {

            tileCounts[currentTile] -= 1;
            tileCounts[nextTile] -= 1;
            tileCounts[tileAfterNext] -= 1;

            searchTileCombinations(
              tileIndex,
              meldCount + 1,
              incompleteGroupCount,
              pairCount,
            );

            tileCounts[currentTile] += 1;
            tileCounts[nextTile] += 1;
            tileCounts[tileAfterNext] += 1;
          }
        }

        /*
         * ⑥ 連続する2枚の搭子
         *
         * 23
         * 34
         * 89
         */
        if (
          incompleteGroupCount < 4 - meldCount &&
          number <= 8
        ) {

          const nextTile =
            `${number + 1}${currentTile[1]}`;

          if (tileCounts[nextTile] > 0) {

            tileCounts[currentTile] -= 1;
            tileCounts[nextTile] -= 1;

            searchTileCombinations(
              tileIndex,
              meldCount,
              incompleteGroupCount + 1,
              pairCount,
            );

            tileCounts[currentTile] += 1;
            tileCounts[nextTile] += 1;
          }
        }

        /*
         * ⑦ 嵌張搭子
         *
         * 13
         * 24
         * 35
         */
        if (
          incompleteGroupCount < 4 - meldCount &&
          number <= 7
        ) {

          const tileAfterNext =
            `${number + 2}${currentTile[1]}`;

          if (tileCounts[tileAfterNext] > 0) {

            tileCounts[currentTile] -= 1;
            tileCounts[tileAfterNext] -= 1;

            searchTileCombinations(
              tileIndex,
              meldCount,
              incompleteGroupCount + 1,
              pairCount,
            );

            tileCounts[currentTile] += 1;
            tileCounts[tileAfterNext] += 1;
          }
        }
      }
    }

    searchTileCombinations(
      0,
      0,
      0,
      0,
    );

    return minimumShanten;
  }


  /*
   * ==========================================
   * 通常形の和了判定
   * ==========================================
   */
  function isCompleteStandardHand(tileTypes, tiles) {

    if (tiles.length !== 14) {
      return false;
    }

    const tileCounts = createTileCounts(tileTypes, tiles);

    function completeMelds(index, melds) {

      while (
        index < tileTypes.length &&
        tileCounts[tileTypes[index]] === 0
      ) {
        index += 1;
      }

      if (index >= tileTypes.length) {
        return melds === 4;
      }

      if (melds >= 4) {
        return false;
      }

      const tile = tileTypes[index];

      /*
       * 刻子
       */
      if (tileCounts[tile] >= 3) {

        tileCounts[tile] -= 3;

        if (completeMelds(index, melds + 1)) {
          return true;
        }

        tileCounts[tile] += 3;
      }

      /*
       * 順子
       */
      if (
        tile[1] !== "z" &&
        Number(tile[0]) <= 7
      ) {

        const next =
          `${Number(tile[0]) + 1}${tile[1]}`;

        const nextNext =
          `${Number(tile[0]) + 2}${tile[1]}`;

        if (
          tileCounts[next] > 0 &&
          tileCounts[nextNext] > 0
        ) {

          tileCounts[tile] -= 1;
          tileCounts[next] -= 1;
          tileCounts[nextNext] -= 1;

          if (completeMelds(index, melds + 1)) {
            return true;
          }

          tileCounts[tile] += 1;
          tileCounts[next] += 1;
          tileCounts[nextNext] += 1;
        }
      }

      return false;
    }

    /*
     * 雀頭を1つ選ぶ
     */
    return tileTypes.some(tile => {

      if (tileCounts[tile] < 2) {
        return false;
      }

      tileCounts[tile] -= 2;

      const complete = completeMelds(0, 0);

      tileCounts[tile] += 2;

      return complete;
    });
  }


  /*
   * ==========================================
   * 七対子シャンテン
   * ==========================================
   */
  function calculateChiitoitsuShanten(tileTypes, tiles) {

    const tileCounts = createTileCounts(
      tileTypes,
      tiles,
    );

    let pairCount = 0;
    let uniqueTileCount = 0;

    tileTypes.forEach(tile => {

      const count = tileCounts[tile];

      if (count > 0) {
        uniqueTileCount += 1;
      }

      if (count >= 2) {
        pairCount += 1;
      }
    });

    /*
     * 基本式
     *
     * 6
     * - 対子数
     * + 7種類に足りない分
     */
    return (
      6 -
      pairCount +
      Math.max(0, 7 - uniqueTileCount)
    );
  }


  /*
   * ==========================================
   * 七対子の和了判定
   * ==========================================
   */
  function isCompleteChiitoitsu(tileTypes, tiles) {

    if (tiles.length !== 14) {
      return false;
    }

    const tileCounts = createTileCounts(
      tileTypes,
      tiles,
    );

    let uniqueTileCount = 0;

    for (const tile of tileTypes) {

      const count = tileCounts[tile];

      if (count > 0) {
        uniqueTileCount += 1;

        /*
         * 七対子では4枚同じ牌は
         * 1つの対子としてではなく、
         * 7対すべてが2枚ずつである必要がある。
         */
        if (count !== 2) {
          return false;
        }
      }
    }

    return uniqueTileCount === 7;
  }


  /*
   * ==========================================
   * 国士無双の対象牌
   * ==========================================
   */
  function getKokushiTiles(tileTypes) {

    return tileTypes.filter(tile => {

      /*
       * 数牌の1・9
       */
      if (tile[1] !== "z") {
        return tile[0] === "1" || tile[0] === "9";
      }

      /*
       * 字牌すべて
       */
      return true;
    });
  }


  /*
   * ==========================================
   * 国士無双シャンテン
   * ==========================================
   */
  function calculateKokushiShanten(tileTypes, tiles) {

    const kokushiTiles = getKokushiTiles(tileTypes);
    const tileCounts = createTileCounts(
      tileTypes,
      tiles,
    );

    let uniqueCount = 0;
    let hasPair = false;

    kokushiTiles.forEach(tile => {

      const count = tileCounts[tile];

      if (count > 0) {
        uniqueCount += 1;
      }

      if (count >= 2) {
        hasPair = true;
      }
    });

    /*
     * 国士無双
     *
     * 13種類すべて
     * ＋
     * そのうち1種類が対子
     */
    return (
      13 -
      uniqueCount -
      (hasPair ? 1 : 0)
    );
  }


  /*
   * ==========================================
   * 国士無双の和了判定
   * ==========================================
   */
  function isCompleteKokushi(tileTypes, tiles) {

    if (tiles.length !== 14) {
      return false;
    }

    const kokushiTiles = getKokushiTiles(tileTypes);
    const tileCounts = createTileCounts(
      tileTypes,
      tiles,
    );

    let uniqueCount = 0;
    let hasPair = false;

    kokushiTiles.forEach(tile => {

      const count = tileCounts[tile];

      if (count > 0) {
        uniqueCount += 1;
      }

      if (count >= 2) {
        hasPair = true;
      }
    });

    return (
      uniqueCount === 13 &&
      hasPair
    );
  }


  /*
   * ==========================================
   * 総合シャンテン
   * ==========================================
   *
   * "standard"
   *   通常形のみ
   *
   * "all"
   *   通常形
   *   七対子
   *   国士無双
   */
  function calculateShanten(
    tileTypes,
    tiles,
    shantenMode,
  ) {

    const standardShanten =
      calculateStandardShanten(
        tileTypes,
        tiles,
      );

    if (shantenMode === "standard") {
      return standardShanten;
    }

    return Math.min(
      standardShanten,
      calculateChiitoitsuShanten(
        tileTypes,
        tiles,
      ),
      calculateKokushiShanten(
        tileTypes,
        tiles,
      ),
    );
  }


  /*
   * ==========================================
   * 総合和了判定
   * ==========================================
   */
  function isCompleteHand(
    tileTypes,
    tiles,
    shantenMode,
  ) {

    /*
     * 通常形
     */
    if (
      isCompleteStandardHand(
        tileTypes,
        tiles,
      )
    ) {
      return true;
    }

    /*
     * standardモードなら
     * 特殊形はここで終了
     */
    if (shantenMode === "standard") {
      return false;
    }

    /*
     * 七対子
     */
    if (
      isCompleteChiitoitsu(
        tileTypes,
        tiles,
      )
    ) {
      return true;
    }

    /*
     * 国士無双
     */
    if (
      isCompleteKokushi(
        tileTypes,
        tiles,
      )
    ) {
      return true;
    }

    return false;
  }


  /*
   * ==========================================
   * メイン解析
   * ==========================================
   */
  function analyze(
    hand,
    wall,
    tileTypes,
    options = {},
  ) {

    /*
     * モード
     *
     * standard:
     *   通常形のみ
     *
     * all:
     *   通常形 + 七対子 + 国士無双
     *
     * デフォルトは通常形のみ
     */
    const shantenMode =
      options.shantenMode === "all"
        ? "all"
        : "standard";


    /*
     * 三麻では萬子2〜8を使わない
     */
    const sanmaTileTypes =
      tileTypes.filter(
        tile =>
          tile[1] !== "m" ||
          tile[0] === "1" ||
          tile[0] === "9",
      );


    /*
     * 牌山の残り枚数
     */
    const remainingTileCounts =
      Object.fromEntries(
        sanmaTileTypes.map(
          tile => [tile, 0],
        ),
      );

    wall.forEach(tile => {

      if (
        remainingTileCounts[tile] !== undefined
      ) {
        remainingTileCounts[tile] += 1;
      }
    });


    /*
     * シャンテン数キャッシュ
     */
    const shantenCache = new Map();

    const getShanten = tiles => {

      const key = sanmaTileTypes
        .map(tile =>
          tiles.filter(
            current => current === tile
          ).length
        )
        .join("");

      if (!shantenCache.has(key)) {

        shantenCache.set(
          key,
          calculateShanten(
            sanmaTileTypes,
            tiles,
            shantenMode,
          ),
        );
      }

      return shantenCache.get(key);
    };


    /*
     * 和了判定
     */
    const getIsAgari = tiles => {

      return isCompleteHand(
        sanmaTileTypes,
        tiles,
        shantenMode,
      );
    };


    const isAgari = getIsAgari(hand);

    /*
     * カン関連を完全撤去したので、
     * 捨てられる牌は手牌そのもの。
     */
    const discardableTiles = hand;

    const candidates = [
      ...new Set(discardableTiles),
    ]
      .map(discarded => {

        const thirteenTiles = [...hand];

        const discardIndex =
          thirteenTiles.indexOf(discarded);

        if (discardIndex !== -1) {
          thirteenTiles.splice(
            discardIndex,
            1,
          );
        }

        const shanten =
          getShanten(thirteenTiles);


        /*
         * 受け入れ牌
         */
        const accepted = sanmaTileTypes
          .map(tile => ({

            tile,

            count:
              remainingTileCounts[tile],

            isAgari:
              getIsAgari([
                ...thirteenTiles,
                tile,
              ]),

            improves:
              getShanten([
                ...thirteenTiles,
                tile,
              ]) < shanten,
          }))

          .filter(
            item => item.count > 0
          );


        /*
         * 和了牌
         */
        const winning =
          accepted.filter(
            item => item.isAgari
          );


        /*
         * シャンテンを進める牌
         */
        const improving =
          accepted.filter(
            item =>
              item.improves &&
              !item.isAgari
          );


        return {

          discarded,

          shanten,

          improving,

          winning,

          total:
            [...improving, ...winning]
              .reduce(
                (sum, item) =>
                  sum + item.count,
                0,
              ),
        };
      })

      .sort(
        (first, second) =>
          first.shanten - second.shanten ||
          second.total - first.total,
      );


    return {
      isAgari,
      candidates,
    };
  }


  globalThis.Ukeire = {
    analyze,
  };

})();