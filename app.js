// 导游证口试练习 — 三关逻辑：带背 / 挖空 / 背诵
(function () {
  'use strict';

  // ===== DOM 引用 =====
  const spotGrid = document.getElementById('spot-grid');
  const selectSection = document.getElementById('select-section');
  const levelSection = document.getElementById('level-section');
  const spotName = document.getElementById('spot-name');
  const spotProgress = document.getElementById('spot-progress');
  const btnBack = document.getElementById('btn-back');
  const levelContent = document.getElementById('level-content');
  const levelTabs = document.querySelectorAll('.level-tab');

  // 配置弹窗
  const configModal = document.getElementById('config-modal');
  const btnConfig = document.getElementById('btn-config');
  const btnConfigClose = document.getElementById('btn-config-close');
  const btnConfigSave = document.getElementById('btn-config-save');
  const cfgAppid = document.getElementById('cfg-appid');
  const cfgApikey = document.getElementById('cfg-apikey');
  const cfgApisecret = document.getElementById('cfg-apisecret');

  // ===== 状态 =====
  let currentQuestion = null;
  let currentLevel = 1;
  let ttsUtterances = [];
  let ttsIndex = 0;
  let ttsPlaying = false;

  // ===== 工具 =====
  function splitSentences(text) {
    return text.split(/(?<=[。！？；])/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function getProgress(id) {
    const raw = localStorage.getItem('daoyou_progress_' + id);
    if (raw) { try { return JSON.parse(raw); } catch (e) { return {}; } }
    return {};
  }

  function saveProgress(id, level, data) {
    const p = getProgress(id);
    p[level] = data;
    localStorage.setItem('daoyou_progress_' + id, JSON.stringify(p));
  }

  function renderSpotGrid() {
    spotGrid.innerHTML = '';
    QUESTIONS.forEach(function (q) {
      const div = document.createElement('div');
      div.className = 'spot-item';
      const p = getProgress(q.id);
      const doneCount = [1, 2, 3].filter(function (lv) { return p[lv] && p[lv].done; }).length;
      if (doneCount > 0) {
        div.classList.add('done');
        div.dataset.progress = doneCount + '/3';
      }
      div.innerHTML = '<span class="spot-name">' + q.name + '</span>' +
        (doneCount > 0 ? '<span class="spot-badge">' + doneCount + '/3</span>' : '');
      div.addEventListener('click', function () { openQuestion(q); });
      spotGrid.appendChild(div);
    });
  }

  // ===== 打开景点 =====
  function openQuestion(q) {
    currentQuestion = q;
    currentLevel = 1;
    spotName.textContent = q.name;
    renderSpotProgress();
    selectSection.hidden = true;
    levelSection.hidden = false;
    switchLevel(1);
    window.scrollTo(0, 0);
  }

  function closeQuestion() {
    stopTTS();
    if (window.XFYUN) { try { window.XFYUN.stop(); } catch (e) {} }
    levelSection.hidden = true;
    selectSection.hidden = false;
    currentQuestion = null;
    renderSpotGrid();
  }

  function renderSpotProgress() {
    const p = getProgress(currentQuestion.id);
    const doneCount = [1, 2, 3].filter(function (lv) { return p[lv] && p[lv].done; }).length;
    spotProgress.textContent = '已完成 ' + doneCount + '/3 关';
    // 更新标签
    levelTabs.forEach(function (tab) {
      const lv = parseInt(tab.dataset.level, 10);
      if (p[lv] && p[lv].done) {
        tab.classList.add('finished');
      } else {
        tab.classList.remove('finished');
      }
    });
  }

  // ===== 关卡切换 =====
  function switchLevel(level) {
    currentLevel = level;
    levelTabs.forEach(function (tab) {
      tab.classList.toggle('active', parseInt(tab.dataset.level, 10) === level);
    });
    stopTTS();
    if (level === 1) renderLevel1();
    else if (level === 2) renderLevel2();
    else if (level === 3) renderLevel3();
  }

  levelTabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      switchLevel(parseInt(tab.dataset.level, 10));
    });
  });

  // ============================================================
  // 第一关：带背朗诵（TTS）
  // ============================================================
  function getTTSVoice() {
    const voices = window.speechSynthesis.getVoices();
    return voices.find(function (v) { return v.lang === 'zh-CN' || v.lang === 'zh_CN'; }) || voices[0] || null;
  }

  function stopTTS() {
    window.speechSynthesis.cancel();
    ttsPlaying = false;
    ttsIndex = 0;
    ttsUtterances = [];
  }

  function renderLevel1() {
    const q = currentQuestion;
    const sentences = splitSentences(q.reference);

    let html = '<div class="level-intro">跟着机器朗读讲解词，熟悉内容后进入下一关</div>';
    html += '<div class="tts-controls">' +
      '<button class="btn-primary" id="btn-tts-play">▶️ 开始跟读</button>' +
      '<button class="btn-secondary" id="btn-tts-stop" disabled>⏹ 停止</button>' +
      '<label class="speed-label">语速 <select id="tts-rate">' +
      '<option value="0.7">慢</option><option value="0.9" selected>正常</option><option value="1.1">快</option>' +
      '</select></label>' +
      '</div>';

    html += '<div class="tts-text">';
    sentences.forEach(function (s, i) {
      html += '<span class="tts-sentence" data-i="' + i + '">' + s + '</span>';
    });
    html += '</div>';

    html += '<div class="level-footer"><button class="btn-success" id="btn-checkin">✅ 完成打卡（进入下一关）</button></div>';

    levelContent.innerHTML = html;

    const btnPlay = document.getElementById('btn-tts-play');
    const btnStop = document.getElementById('btn-tts-stop');
    const rateSel = document.getElementById('tts-rate');

    btnPlay.addEventListener('click', function () {
      playTTS(sentences, parseFloat(rateSel.value), btnPlay, btnStop);
    });
    btnStop.addEventListener('click', function () {
      stopTTS();
      btnPlay.disabled = false;
      btnStop.disabled = true;
      highlightSentence(-1);
    });

    document.getElementById('btn-checkin').addEventListener('click', function () {
      const p = getProgress(q.id);
      p[1] = { done: true, time: new Date().toISOString() };
      localStorage.setItem('daoyou_progress_' + q.id, JSON.stringify(p));
      renderSpotProgress();
      switchLevel(2);
    });
  }

  function highlightSentence(index) {
    document.querySelectorAll('.tts-sentence').forEach(function (el, i) {
      el.classList.toggle('active', i === index);
      if (i === index) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function playTTS(sentences, rate, btnPlay, btnStop) {
    stopTTS();
    ttsUtterances = sentences.map(function (s) {
      const u = new SpeechSynthesisUtterance(s);
      u.lang = 'zh-CN';
      u.rate = rate;
      const voice = getTTSVoice();
      if (voice) u.voice = voice;
      return u;
    });

    ttsIndex = 0;
    ttsPlaying = true;
    btnPlay.disabled = true;
    btnStop.disabled = false;

    ttsUtterances.forEach(function (u, i) {
      u.onstart = function () { highlightSentence(i); };
      u.onend = function () {
        if (!ttsPlaying) return;
        if (i < ttsUtterances.length - 1) {
          // 朗读下一句
          window.speechSynthesis.speak(ttsUtterances[i + 1]);
        } else {
          // 全部读完
          ttsPlaying = false;
          btnPlay.disabled = false;
          btnStop.disabled = true;
          highlightSentence(-1);
        }
      };
    });
    window.speechSynthesis.speak(ttsUtterances[0]);
  }

  // ============================================================
  // 第二关：挖空填空
  // ============================================================
  function renderLevel2() {
    const q = currentQuestion;
    const sentences = splitSentences(q.reference);

    // 每个采分点只选一个关键词挖空（优先最长、且在正文出现的）
    const blanks = []; // { sentenceIdx, kw, kpIdx }
    q.keyPoints.forEach(function (kp, kpIdx) {
      const sortedKws = kp.keywords.slice().sort(function (a, b) { return b.length - a.length; });
      for (let i = 0; i < sortedKws.length; i++) {
        const kw = sortedKws[i];
        for (let sIdx = 0; sIdx < sentences.length; sIdx++) {
          if (sentences[sIdx].includes(kw)) {
            blanks.push({ sentenceIdx: sIdx, kw: kw, kpIdx: kpIdx });
            return; // 该采分点已选好，跳到下一个采分点
          }
        }
      }
    });

    if (blanks.length === 0) {
      levelContent.innerHTML = '<div class="level-intro">该景点暂无可用挖空词，请直接进入第三关</div>' +
        '<div class="level-footer"><button class="btn-success" id="btn-skip2">跳到第三关 →</button></div>';
      document.getElementById('btn-skip2').addEventListener('click', function () { switchLevel(3); });
      return;
    }

    // 按句子分组
    const bySentence = {};
    blanks.forEach(function (b, idx) {
      b.idx = idx;
      if (!bySentence[b.sentenceIdx]) bySentence[b.sentenceIdx] = [];
      bySentence[b.sentenceIdx].push(b);
    });

    // 生成挖空句子（每句显示一次，内含多个输入框）
    let html = '<div class="level-intro">把下面句子中挖掉的采分点填出来（共 ' + blanks.length + ' 空）</div>';
    html += '<div class="fill-items">';

    Object.keys(bySentence).forEach(function (sIdx) {
      let sentence = sentences[sIdx];
      const group = bySentence[sIdx].slice().sort(function (a, b) {
        return sentence.indexOf(a.kw) - sentence.indexOf(b.kw);
      });
      let masked = sentence;
      group.forEach(function (b) {
        masked = masked.replace(b.kw, '<input type="text" class="fill-input" data-idx="' + b.idx + '" placeholder="____">');
      });
      html += '<div class="fill-item"><div class="fill-sentence">' + masked + '</div></div>';
    });

    html += '</div>';
    html += '<div class="level-footer"><button class="btn-primary" id="btn-check2">核对答案</button></div>';

    levelContent.innerHTML = html;

    document.getElementById('btn-check2').addEventListener('click', function () {
      checkFillAnswers(blanks);
    });
  }

  function escapeHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function checkFillAnswers(blanks) {
    let correct = 0;
    const inputs = document.querySelectorAll('.fill-input');
    inputs.forEach(function (input) {
      const idx = parseInt(input.dataset.idx, 10);
      const answer = blanks[idx].kw;
      const isCorrect = input.value.trim() === answer;
      if (isCorrect) {
        correct++;
        input.classList.add('correct');
        input.value = answer;
      } else {
        input.classList.add('wrong');
      }
      input.disabled = true;
    });

    const total = blanks.length;
    const resultHtml = '<div class="fill-result">答对 ' + correct + ' / ' + total +
      (correct === total ? ' 🎉 全部正确！' : '，未答对的已标红') + '</div>';

    const footer = document.querySelector('.level-footer');
    footer.innerHTML = resultHtml +
      '<button class="btn-success" id="btn-next3">进入第三关 →</button>' +
      (correct === total ? '' : '<button class="btn-secondary" id="btn-retry2">重新作答</button>');

    if (correct === total) {
      const p = getProgress(currentQuestion.id);
      p[2] = { done: true, time: new Date().toISOString() };
      localStorage.setItem('daoyou_progress_' + currentQuestion.id, JSON.stringify(p));
      renderSpotProgress();
    }

    document.getElementById('btn-next3').addEventListener('click', function () { switchLevel(3); });
    const retry = document.getElementById('btn-retry2');
    if (retry) retry.addEventListener('click', function () { renderLevel2(); });
  }

  // ============================================================
  // 第三关：语音背诵（讯飞 ASR）
  // ============================================================
  function renderLevel3() {
    const q = currentQuestion;
    let html = '<div class="level-intro">完整口头背诵讲解词，系统自动转文字并核对采分点</div>';

    html += '<div class="prompt-box"><h3>讲解题目</h3><p>' + q.prompt + '</p></div>';

    html += '<div class="record-controls">' +
      '<button class="btn-record" id="btn-record">🎤 开始背诵</button>' +
      '<div class="record-status" id="record-status">点击按钮后开始背诵</div>' +
      '</div>';

    html += '<div class="transcript-box" id="transcript-box" hidden>' +
      '<h3>你的背诵（语音转写）</h3><div class="transcript" id="transcript"></div></div>';

    html += '<div class="result-box" id="result-box" hidden>' +
      '<h3>核对结果</h3><div class="score-display" id="score-display"></div>' +
      '<div class="keypoints-list" id="keypoints-list"></div>' +
      '<button class="btn-reference" id="btn-reference">📖 查看参考答案</button>' +
      '<div class="reference" id="reference" hidden></div></div>';

    levelContent.innerHTML = html;

    const btnRecord = document.getElementById('btn-record');
    const recordStatus = document.getElementById('record-status');
    const transcriptBox = document.getElementById('transcript-box');
    const transcriptEl = document.getElementById('transcript');
    const resultBox = document.getElementById('result-box');

    let finalText = '';
    let recording = false;

    btnRecord.addEventListener('click', function () {
      if (recording) {
        // 停止
        recording = false;
        btnRecord.textContent = '🎤 重新背诵';
        btnRecord.classList.remove('recording');
        recordStatus.textContent = '✅ 背诵结束，正在核对...';
        window.XFYUN.stop();
        // 讯飞 onEnd 后核对
      } else {
        // 检查配置
        if (!window.XFYUN.hasConfig()) {
          recordStatus.textContent = '⚠️ 请先点右上角「设置」填写讯飞凭证';
          return;
        }
        finalText = '';
        transcriptEl.textContent = '';
        transcriptBox.hidden = false;
        resultBox.hidden = true;
        recording = true;
        btnRecord.textContent = '⏹ 结束背诵';
        btnRecord.classList.add('recording');
        recordStatus.textContent = '🎙️ 正在听你背诵...';

        window.XFYUN.start({
          onResult: function (text, isFinal) {
            finalText += text;
            transcriptEl.textContent = finalText;
          },
          onError: function (msg) {
            recordStatus.textContent = msg;
            recording = false;
            btnRecord.textContent = '🎤 重新背诵';
            btnRecord.classList.remove('recording');
          },
          onEnd: function () {
            recording = false;
            btnRecord.textContent = '🎤 重新背诵';
            btnRecord.classList.remove('recording');
            if (finalText.trim()) {
              recordStatus.textContent = '✅ 已识别，核对中';
              checkAnswer(finalText);
            } else {
              recordStatus.textContent = '未识别到内容，请重试';
            }
          }
        });
      }
    });

    // 参考答案
    const btnReference = document.getElementById('btn-reference');
    const referenceEl = document.getElementById('reference');
    btnReference.addEventListener('click', function () {
      referenceEl.textContent = q.reference;
      referenceEl.hidden = !referenceEl.hidden;
      btnReference.textContent = referenceEl.hidden ? '📖 查看参考答案' : '🙈 收起参考答案';
    });
  }

  function checkAnswer(transcript) {
    const q = currentQuestion;
    const keyPoints = q.keyPoints;
    let hitCount = 0;
    const items = [];

    keyPoints.forEach(function (kp) {
      const matchedKeyword = kp.keywords.find(function (kw) { return transcript.includes(kw); });
      const hit = !!matchedKeyword;
      if (hit) hitCount++;
      items.push({ kp: kp, hit: hit, matchedKeyword: matchedKeyword });
    });

    const total = keyPoints.length;
    const percent = Math.round((hitCount / total) * 100);

    document.getElementById('score-display').innerHTML =
      '<div class="score-number">' + hitCount + ' / ' + total + '</div>' +
      '<div class="score-label">命中采分点（' + percent + '%）</div>';

    const list = document.getElementById('keypoints-list');
    list.innerHTML = '';
    items.forEach(function (item) {
      const div = document.createElement('div');
      div.className = 'keypoint ' + (item.hit ? 'hit' : 'miss');
      const detail = item.hit
        ? '<div class="keypoint-hit-detail">命中：' + item.matchedKeyword + '</div>'
        : '<div class="keypoint-miss-detail">未提及</div>';
      div.innerHTML = '<span class="keypoint-icon">' + (item.hit ? '✅' : '❌') + '</span>' +
        '<div class="keypoint-text">' + item.kp.text + detail + '</div>';
      list.appendChild(div);
    });

    document.getElementById('result-box').hidden = false;

    // 记录第三关完成
    const p = getProgress(q.id);
    p[3] = { done: true, score: percent, time: new Date().toISOString() };
    localStorage.setItem('daoyou_progress_' + q.id, JSON.stringify(p));
    renderSpotProgress();
  }

  // ============================================================
  // 配置弹窗
  // ============================================================
  function openConfig() {
    const c = window.XFYUN.getConfig();
    cfgAppid.value = c.appId;
    cfgApikey.value = c.apiKey;
    cfgApisecret.value = c.apiSecret;
    configModal.hidden = false;
  }

  btnConfig.addEventListener('click', openConfig);
  btnConfigClose.addEventListener('click', function () { configModal.hidden = true; });
  btnConfigSave.addEventListener('click', function () {
    window.XFYUN.saveConfig(cfgAppid.value, cfgApikey.value, cfgApisecret.value);
    configModal.hidden = true;
    alert('讯飞凭证已保存');
  });

  // ===== 事件绑定 =====
  btnBack.addEventListener('click', closeQuestion);

  // ===== 初始化 =====
  function init() {
    renderSpotGrid();
    // 预加载 TTS 语音
    if (window.speechSynthesis) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = function () { window.speechSynthesis.getVoices(); };
    }
  }

  init();
})();
