(function () {
  'use strict';

  if (!window.ChoiceTest) {
    window.ChoiceTest = {};
  }

  var data = window.ChoiceTest.DATA;

  function createRng(seed) {
    if (typeof seed !== 'number') {
      return Math.random;
    }
    var state = (seed >>> 0) || 1;
    return function () {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  function shuffle(list, rng) {
    var arr = list.slice();
    var i;
    var j;
    var temp;
    for (i = arr.length - 1; i > 0; i -= 1) {
      j = Math.floor(rng() * (i + 1));
      temp = arr[i];
      arr[i] = arr[j];
      arr[j] = temp;
    }
    return arr;
  }

  function drawRound(options) {
    var opts = options || {};
    var rng = createRng(opts.seed);
    var roundSize = typeof opts.roundSize === 'number' ? opts.roundSize : data.ROUND_SIZE;
    var buckets = {};
    var axisIds = [];
    var i;
    var axisId;

    for (i = 0; i < data.AXES.length; i += 1) {
      axisId = data.AXES[i].id;
      axisIds.push(axisId);
      buckets[axisId] = [];
    }

    for (i = 0; i < data.QUESTIONS.length; i += 1) {
      var q = data.QUESTIONS[i];
      if (!buckets[q.axis]) {
        buckets[q.axis] = [];
      }
      buckets[q.axis].push(q);
    }

    // 每个轴内部打乱，但优先保留 featured 题目（如“追涨杀跌 vs 躺平吃息”）
    for (i = 0; i < axisIds.length; i += 1) {
      axisId = axisIds[i];
      var list = buckets[axisId];
      var featured = [];
      var rest = [];
      var k;
      for (k = 0; k < list.length; k += 1) {
        if (list[k].featured) {
          featured.push(list[k]);
        } else {
          rest.push(list[k]);
        }
      }
      buckets[axisId] = featured.concat(shuffle(rest, rng));
    }

    // 交错抽题，保证连续两题尽量不属同一主轴
    var selected = [];
    var roundIndex = 0;
    var featuredFirst = [];
    var leftovers = [];

    for (i = 0; i < axisIds.length; i += 1) {
      axisId = axisIds[i];
      if (buckets[axisId].length > 0 && buckets[axisId][0].featured) {
        featuredFirst.push(buckets[axisId].shift());
      }
    }

    for (i = 0; i < featuredFirst.length && selected.length < roundSize; i += 1) {
      selected.push(featuredFirst[i]);
    }

    var shuffledAxes = shuffle(axisIds, rng);
    var progressed = true;
    while (selected.length < roundSize && progressed) {
      progressed = false;
      for (i = 0; i < shuffledAxes.length && selected.length < roundSize; i += 1) {
        axisId = shuffledAxes[i];
        if (buckets[axisId].length > 0) {
          selected.push(buckets[axisId].shift());
          progressed = true;
        }
      }
      roundIndex += 1;
      if (roundIndex > 20) {
        break;
      }
    }

    // 若题库还有剩余，补充安全兜底
    for (i = 0; i < axisIds.length; i += 1) {
      axisId = axisIds[i];
      leftovers = leftovers.concat(buckets[axisId]);
    }
    if (selected.length < roundSize && leftovers.length > 0) {
      var extra = shuffle(leftovers, rng);
      for (i = 0; i < extra.length && selected.length < roundSize; i += 1) {
        selected.push(extra[i]);
      }
    }

    // 选项左右顺序每题按局随机（第一题 featured 保持自然顺序便于辨识）
    var deck = [];
    for (i = 0; i < selected.length; i += 1) {
      var src = selected[i];
      var flip = src.featured && i === 0 ? false : rng() < 0.5;
      var pair = flip ? [src.choices[1], src.choices[0]] : [src.choices[0], src.choices[1]];
      deck.push({
        id: src.id,
        axis: src.axis,
        prompt: src.prompt,
        hookTopic: src.hookTopic || src.prompt,
        choices: pair
      });
    }
    return deck;
  }

  function createSession(options) {
    var deck = (options && Array.isArray(options.deck)) ? options.deck : drawRound(options);
    return {
      deck: deck,
      index: 0,
      answers: [],
      answeredCount: 0,
      timeoutCount: 0,
      locked: false,
      finished: false
    };
  }

  function currentQuestion(session) {
    if (!session || session.finished || session.index >= session.deck.length) {
      return null;
    }
    return session.deck[session.index];
  }

  function submitAnswer(session, choiceIndex) {
    if (!session || session.finished || session.locked) {
      return { accepted: false, reason: 'locked-or-finished' };
    }
    var q = currentQuestion(session);
    if (!q) {
      session.finished = true;
      return { accepted: false, reason: 'no-question' };
    }
    if (choiceIndex !== 0 && choiceIndex !== 1) {
      return { accepted: false, reason: 'invalid-choice' };
    }

    session.locked = true;
    var picked = q.choices[choiceIndex];
    session.answers.push({
      questionId: q.id,
      axis: q.axis,
      choiceIndex: choiceIndex,
      choiceText: picked.text,
      weights: picked.weights,
      timeout: false
    });
    session.answeredCount += 1;
    session.index += 1;
    if (session.index >= session.deck.length) {
      session.finished = true;
    }
    return {
      accepted: true,
      question: q,
      choiceIndex: choiceIndex,
      picked: picked,
      finished: session.finished
    };
  }

  function skipTimeout(session) {
    if (!session || session.finished || session.locked) {
      return { accepted: false, reason: 'locked-or-finished' };
    }
    var q = currentQuestion(session);
    if (!q) {
      session.finished = true;
      return { accepted: false, reason: 'no-question' };
    }
    session.locked = true;
    session.answers.push({
      questionId: q.id,
      axis: q.axis,
      choiceIndex: -1,
      choiceText: '',
      weights: null,
      timeout: true
    });
    session.timeoutCount += 1;
    session.index += 1;
    if (session.index >= session.deck.length) {
      session.finished = true;
    }
    return {
      accepted: true,
      question: q,
      timeout: true,
      finished: session.finished
    };
  }

  function unlockNext(session) {
    if (session && !session.finished) {
      session.locked = false;
    }
  }

  function computeResult(session) {
    var axisStats = {};
    var i;
    var axis;
    var answer;
    var axisId;
    var weight;

    for (i = 0; i < data.AXES.length; i += 1) {
      axis = data.AXES[i];
      axisStats[axis.id] = {
        id: axis.id,
        label: axis.label,
        negLabel: axis.negLabel,
        posLabel: axis.posLabel,
        color: axis.color,
        sum: 0,
        max: 0,
        answered: 0,
        lastSign: 1,
        tied: false,
        value: 0,
        direction: '+'
      };
    }

    for (i = 0; i < session.answers.length; i += 1) {
      answer = session.answers[i];
      if (answer.timeout || !answer.weights) {
        continue;
      }
      var keys = Object.keys(answer.weights);
      var k;
      for (k = 0; k < keys.length; k += 1) {
        axisId = keys[k];
        if (!axisStats[axisId]) {
          continue;
        }
        weight = answer.weights[axisId];
        axisStats[axisId].sum += weight;
        axisStats[axisId].max += Math.abs(weight);
        axisStats[axisId].answered += 1;
        if (weight !== 0) {
          axisStats[axisId].lastSign = weight > 0 ? 1 : -1;
        }
      }
    }

    var axisList = [];
    var tiedAxes = 0;
    var missingAxes = 0;
    var keyChars = [];

    for (i = 0; i < data.AXES.length; i += 1) {
      axisId = data.AXES[i].id;
      var st = axisStats[axisId];
      if (st.answered === 0 || st.max === 0) {
        st.value = 0;
        st.direction = '+';
        st.missing = true;
        missingAxes += 1;
      } else {
        st.value = st.sum / st.max;
        st.missing = false;
        if (st.sum === 0) {
          st.tied = true;
          tiedAxes += 1;
          st.direction = st.lastSign >= 0 ? '+' : '-';
        } else {
          st.direction = st.sum > 0 ? '+' : '-';
        }
      }
      keyChars.push(st.direction);
      axisList.push(st);
    }

    var nearNeutralCount = 0;
    for (i = 0; i < axisList.length; i += 1) {
      if (!axisList[i].missing && Math.abs(axisList[i].value) <= 0.35) {
        nearNeutralCount += 1;
      }
    }

    var archetypeKey;
    if (session.answeredCount < 4 || missingAxes >= 2) {
      archetypeKey = 'ghost';
    } else if (tiedAxes >= 2 || (session.answeredCount >= 8 && tiedAxes >= 1 && nearNeutralCount === 3)) {
      archetypeKey = 'balanced';
    } else {
      archetypeKey = keyChars.join('');
    }

    var archetype = data.ARCHETYPES[archetypeKey] || data.ARCHETYPES['+++'];
    var hookQuestion = pickHookQuestion(session);
    var shareText = buildShareText(archetype, hookQuestion);

    return {
      archetype: archetype,
      archetypeKey: archetypeKey,
      axes: axisList,
      answeredCount: session.answeredCount,
      totalCount: session.deck.length,
      timeoutCount: session.timeoutCount,
      hookQuestion: hookQuestion,
      shareText: shareText
    };
  }

  function pickHookQuestion(session) {
    if (!session || !session.deck || session.deck.length === 0) {
      return null;
    }
    var i;
    for (i = 0; i < session.deck.length; i += 1) {
      if (session.deck[i].id === 'chase-or-nap') {
        return session.deck[i];
      }
    }
    return session.deck[0];
  }

  function buildShareText(archetype, hookQuestion) {
    var tagsLine = archetype.tags.map(function (t) { return '#' + t; }).join(' ');
    var hook = '';
    if (hookQuestion && hookQuestion.choices && hookQuestion.choices.length === 2) {
      hook = ' ' + hookQuestion.hookTopic + '你选「' + hookQuestion.choices[0].text +
        '」还是「' + hookQuestion.choices[1].text + '」？';
    }
    return '测出我是「' + archetype.title + '」（稀有度 ' + archetype.rarity + '）' +
      tagsLine + ' —— ' + archetype.quote + hook + '（虚拟娱乐·非投资建议）';
  }

  window.ChoiceTest.Engine = {
    drawRound: drawRound,
    createSession: createSession,
    currentQuestion: currentQuestion,
    submitAnswer: submitAnswer,
    skipTimeout: skipTimeout,
    unlockNext: unlockNext,
    computeResult: computeResult,
    buildShareText: buildShareText
  };
})();
