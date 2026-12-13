(() => {
  const AGARI_SHANTEN = -1;

  // 牌山・入力チェック・解析で同じ牌種と並び順を使う。
  function getSanmaTileTypes(tileTypes) {
    return tileTypes.filter(
      (tile) => tile[1] !== "m" || tile[0] === "1" || tile[0] === "9",
    );
  }

  function createTileCounts(tileTypes, tiles) {
    const counts = Object.fromEntries(tileTypes.map((tile) => [tile, 0]));
    for (const tile of tiles) {
      if (counts[tile] !== undefined) counts[tile] += 1;
    }
    return counts;
  }

  // 通常形は4面子と1雀頭。各分岐で使った牌を戻し、次の組み合わせを試す。
  function calculateStandardShanten(tileTypes, counts) {
    let minimum = 8;

    function search(index, melds, taatsu, hasPair) {
      if (melds > 4 || minimum === AGARI_SHANTEN) return;

      const usableTaatsu = Math.min(taatsu, 4 - melds);
      const shanten = 8 - 2 * melds - usableTaatsu - (hasPair ? 1 : 0);
      minimum = Math.min(minimum, shanten);
      if (minimum === AGARI_SHANTEN) return;

      while (index < tileTypes.length && counts[tileTypes[index]] === 0) {
        index += 1;
      }
      if (index === tileTypes.length) return;

      const tile = tileTypes[index];
      const canAddTaatsu = taatsu < 4 - melds;

      // どの分岐でも最初の1枚を使う。まずは孤立牌として外す。
      counts[tile] -= 1;
      search(index, melds, taatsu, hasPair);

      // 対子は雀頭にも搭子にも使える。
      if (counts[tile] >= 1) {
        counts[tile] -= 1;
        if (!hasPair) search(index, melds, taatsu, true);
        if (canAddTaatsu) search(index, melds, taatsu + 1, hasPair);
        counts[tile] += 1;
      }

      // 刻子
      if (counts[tile] >= 2) {
        counts[tile] -= 2;
        search(index, melds + 1, taatsu, hasPair);
        counts[tile] += 2;
      }

      // 数牌だけが順子・隣り合う搭子・嵌張搭子を作れる。
      if (tile[1] !== "z") {
        const rank = Number(tile[0]);
        const next = `${rank + 1}${tile[1]}`;
        const afterNext = `${rank + 2}${tile[1]}`;
        const hasNext = rank <= 8 && counts[next] > 0;
        const hasAfterNext = rank <= 7 && counts[afterNext] > 0;

        if (hasNext && hasAfterNext) {
          counts[next] -= 1;
          counts[afterNext] -= 1;
          search(index, melds + 1, taatsu, hasPair);
          counts[next] += 1;
          counts[afterNext] += 1;
        }
        if (canAddTaatsu && hasNext) {
          counts[next] -= 1;
          search(index, melds, taatsu + 1, hasPair);
          counts[next] += 1;
        }
        if (canAddTaatsu && hasAfterNext) {
          counts[afterNext] -= 1;
          search(index, melds, taatsu + 1, hasPair);
          counts[afterNext] += 1;
        }
      }

      counts[tile] += 1;
    }

    search(0, 0, 0, false);
    return minimum;
  }

  function calculateChiitoitsuShanten(counts) {
    let unique = 0;
    let pairs = 0;
    for (const count of Object.values(counts)) {
      if (count > 0) unique += 1;
      if (count >= 2) pairs += 1; // 同じ牌が4枚あっても対子は1組。
    }
    return 6 - pairs + Math.max(0, 7 - unique);
  }

  function calculateKokushiShanten(counts, terminalsAndHonors) {
    let unique = 0;
    let hasPair = false;
    for (const tile of terminalsAndHonors) {
      if (counts[tile] > 0) unique += 1;
      if (counts[tile] >= 2) hasPair = true;
    }
    return 13 - unique - (hasPair ? 1 : 0);
  }

  // 14枚のときだけ、向聴数 -1 が和了を表す。13枚の聴牌は 0。
  function isWinningHand(tileCount, shanten) {
    return tileCount === 14 && shanten === AGARI_SHANTEN;
  }

  function analyze(hand, wall, tileTypes, options = {}) {
    const types = getSanmaTileTypes(tileTypes);
    const remaining = createTileCounts(types, wall);
    const drawable = types.filter((tile) => remaining[tile] > 0);
    const includeSpecial = options.shantenMode === "all";
    const terminalsAndHonors = types.filter(
      (tile) => tile[1] === "z" || tile[0] === "1" || tile[0] === "9",
    );

    function getShanten(tiles) {
      const counts = createTileCounts(types, tiles);
      const standard = calculateStandardShanten(types, counts);
      if (!includeSpecial) return standard;

      return Math.min(
        standard,
        calculateChiitoitsuShanten(counts),
        calculateKokushiShanten(counts, terminalsAndHonors),
      );
    }

    const currentShanten = getShanten(hand);

    function analyzeDiscard(discarded) {
      const afterDiscard = [...hand];
      afterDiscard.splice(afterDiscard.indexOf(discarded), 1);
      const shanten = getShanten(afterDiscard);
      const improving = [];
      const winning = [];
      let total = 0;

      for (const tile of drawable) {
        // 捨てた牌と同じ牌を引くと、打牌前と同じ手牌に戻る。
        const nextShanten = tile === discarded
          ? currentShanten
          : getShanten([...afterDiscard, tile]);
        const isAgari = isWinningHand(afterDiscard.length + 1, nextShanten);
        const improves = nextShanten < shanten;
        if (!isAgari && !improves) continue;

        const count = remaining[tile];
        const item = { tile, count, isAgari, improves };
        if (isAgari) winning.push(item);
        else improving.push(item);
        total += count;
      }

      return { discarded, shanten, improving, winning, total };
    }

    // 同じ牌は1候補にまとめ、向聴数・受け入れ枚数が同じなら手牌の順を保つ。
    const candidates = [...new Set(hand)]
      .map(analyzeDiscard)
      .sort((a, b) => a.shanten - b.shanten || b.total - a.total);

    return { isAgari: isWinningHand(hand.length, currentShanten), candidates };
  }

  globalThis.Ukeire = { analyze, getSanmaTileTypes };
})();
