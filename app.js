"use strict";

(() => {
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  const HISTORY_KEY = "keyflow.history.v2";
  const THEME_KEY = "keyflow.theme.v1";
  const ACCENT_KEY = "keyflow.accent.v1";
  const PREFS_KEY = "keyflow.preferences.v1";
  const GOAL_KEY = "keyflow.daily-goal.v1";
  const MAX_HISTORY = 100;
  const MAX_NON_TIME_SECONDS = 300;
  const QUOTE_API = "https://dummyjson.com/quotes/random";

  const FALLBACK = {
    easy: [
      "Small steps create lasting change. Practice a little every day and let your progress grow naturally.",
      "A calm mind helps us learn. Take your time, stay focused, and enjoy the process of getting better.",
      "Good habits begin with simple actions. Keep showing up, stay curious, and trust your daily effort."
    ],
    medium: [
      "Progress rarely happens in a single moment. It grows through consistent effort, thoughtful practice, and the willingness to learn from mistakes.",
      "Technology becomes more useful when it solves real problems. Clear thinking, careful design, and patient improvement make a meaningful difference.",
      "Focus is not about doing everything at once. It is about giving one important task your attention and allowing good work to develop."
    ],
    hard: [
      "Precision is developed through repetition, observation, and deliberate correction. Instead of rushing toward perfection, concentrate on the quality of each individual decision.",
      "Reliable software emerges from thoughtful architecture, explicit assumptions, predictable behavior, and a willingness to improve imperfect solutions through measurable feedback.",
      "A meaningful learning process combines curiosity with discipline. Challenge familiar assumptions, evaluate evidence carefully, and transform useful discoveries into consistent practice."
    ]
  };

  const state = {
    screen: "home",
    mode: "time",
    difficulty: "medium",
    setting: 60,
    passage: "",
    chars: [],
    typed: "",
    started: false,
    paused: false,
    pauseStartedAt: 0,
    pausedDuration: 0,
    finished: false,
    startedAt: 0,
    deadline: 0,
    elapsedMs: 0,
    timerId: null,
    sampleId: null,
    samples: [],
    lastSampleSecond: -1,
    lastResult: null,
    loadToken: 0,
    toastId: null,
    preferences: { fontSize: 16, caret: "line", sound: false, reducedEffects: false },
    historyFilter: "all"
  };

  const el = {
    screens: { home: $("#homeScreen"), practice: $("#practiceScreen"), result: $("#resultScreen"), history: $("#historyScreen") },
    navButtons: $$(".nav-button"),
    modeButtons: $$(".mode-options [data-mode]"),
    settingSelect: $("#settingSelect"),
    settingLabel: $("#settingLabel"),
    difficultySelect: $("#difficultySelect"),
    startButton: $("#startButton"),
    themeToggle: $("#themeToggle"),
    accentSelect: $("#accentSelect"),
    typingCard: $("#typingCard"),
    typingStage: $("#typingStage"),
    typingText: $("#typingText"),
    typingInput: $("#typingInput"),
    focusStartButton: $("#focusStartButton"),
    pauseButton: $("#pauseButton"),
    activeModeLabel: $("#activeModeLabel"),
    typingStatus: $("#typingStatus"),
    textSource: $("#textSource"),
    wpmValue: $("#wpmValue"),
    accuracyValue: $("#accuracyValue"),
    timerValue: $("#timerValue"),
    timerLabel: $("#timerLabel"),
    errorsValue: $("#errorsValue"),
    progressFill: $("#progressFill"),
    practiceMessage: $("#practiceMessage"),
    resultChart: $("#resultChart"),
    historyChart: $("#historyChart"),
    historyTableBody: $("#historyTableBody"),
    historyEmpty: $("#historyEmpty"),
    toast: $("#toast"),
    pauseOverlay: $("#pauseOverlay"),
    resumeOverlayButton: $("#resumeOverlayButton"),
    dailyGoalSelect: $("#dailyGoalSelect"),
    typingFontSize: $("#typingFontSize"),
    caretStyle: $("#caretStyle"),
    soundEnabled: $("#soundEnabled"),
    reducedEffects: $("#reducedEffects"),
    achievementList: $("#achievementList"),
    historyModeFilter: $("#historyModeFilter")
  };

  function safeReadHistory() {
    try {
      const data = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      if (!Array.isArray(data)) return [];
      return data.filter((item) =>
        item && typeof item.id === "string" &&
        Number.isFinite(item.wpm) && Number.isFinite(item.accuracy) &&
        typeof item.date === "string"
      ).slice(0, MAX_HISTORY);
    } catch {
      return [];
    }
  }

  function safeSaveHistory(history) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, MAX_HISTORY)));
      return true;
    } catch {
      showToast("Could not save results. Browser storage may be unavailable.");
      return false;
    }
  }

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.add("visible");
    clearTimeout(state.toastId);
    state.toastId = setTimeout(() => el.toast.classList.remove("visible"), 2800);
  }

  function navigate(screenName) {
    if (!el.screens[screenName]) return;
    if (state.screen === "practice" && screenName !== "practice" && !state.finished) stopClock();

    state.screen = screenName;
    Object.entries(el.screens).forEach(([name, screen]) => {
      screen.classList.toggle("active", name === screenName);
      screen.setAttribute("aria-hidden", String(name !== screenName));
    });
    el.navButtons.forEach((button) => button.classList.toggle("active", button.dataset.screen === screenName));
    if (screenName === "history") renderHistory();
    if (screenName === "home") updateGrowthDashboard();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateSettingOptions() {
    const previous = String(state.setting);
    const select = el.settingSelect;
    select.replaceChildren();

    let options;
    if (state.mode === "time") {
      el.settingLabel.textContent = "Test duration";
      options = [
        ["15", "15 seconds"], ["30", "30 seconds"], ["60", "60 seconds"],
        ["120", "120 seconds"], ["300", "5 minutes"]
      ];
    } else if (state.mode === "words") {
      el.settingLabel.textContent = "Word target";
      options = [["10", "10 words"], ["25", "25 words"], ["50", "50 words"], ["100", "100 words"], ["200", "200 words"]];
    } else {
      el.settingLabel.textContent = "Quote length";
      options = [["short", "Short quote"], ["medium", "Medium quote"], ["long", "Long passage"]];
    }

    options.forEach(([value, label]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      select.appendChild(option);
    });

    const desired = state.mode === "quote" ? (["short", "medium", "long"].includes(previous) ? previous : "medium")
      : options.some(([value]) => value === previous) ? previous : (state.mode === "time" ? "60" : "25");
    select.value = desired;
    state.setting = state.mode === "quote" ? desired : Number(desired);
  }

  function selectMode(mode) {
    if (!["time", "words", "quote"].includes(mode)) return;
    state.mode = mode;
    el.modeButtons.forEach((button) => {
      const selected = button.dataset.mode === mode;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    updateSettingOptions();
  }

  function normalizeText(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }

  function countWords(text) {
    return normalizeText(text).split(/\s+/).filter(Boolean).length;
  }

  // Count only words that have actually been completed, not the first character of a word.
  function completedWords() {
    const typed = Array.from(state.typed);
    if (!typed.length) return 0;
    let words = 0;
    for (let i = 0; i < typed.length; i += 1) {
      if (/\s/.test(typed[i])) words += 1;
    }
    const last = typed[typed.length - 1];
    const nextExpected = state.chars[typed.length];
    if (!/\s/.test(last) && (nextExpected === undefined || /\s/.test(nextExpected))) words += 1;
    return words;
  }

  async function fetchQuote() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const response = await fetch(QUOTE_API, { signal: controller.signal, cache: "no-store" });
      if (!response.ok) throw new Error("Quote service unavailable");
      const data = await response.json();
      const quote = normalizeText(data.quote);
      if (quote.length < 20) throw new Error("Quote too short");
      return quote;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function getQuotes(count) {
    const results = await Promise.allSettled(Array.from({ length: count }, () => fetchQuote()));
    return [...new Set(results.filter((r) => r.status === "fulfilled").map((r) => r.value))];
  }

  function fallbackTexts() {
    return [...FALLBACK[state.difficulty]];
  }

  function buildPassage(sources, targetWords) {
    const unique = [...new Set(sources.map(normalizeText).filter(Boolean))];
    const list = unique.length ? unique : fallbackTexts();
    const result = [];
    let index = 0;
    while (countWords(result.join(" ")) < targetWords && index < 100) {
      result.push(list[index % list.length]);
      index += 1;
    }
    return result.join(" ");
  }

  async function startNewSession() {
    state.setting = el.settingSelect.value === "short" ? "short"
      : el.settingSelect.value === "medium" ? "medium"
      : el.settingSelect.value === "long" ? "long"
      : Number(el.settingSelect.value);
    state.difficulty = el.difficultySelect.value;
    const token = ++state.loadToken;

    el.startButton.disabled = true;
    el.startButton.querySelector("span:first-child").textContent = "Preparing session…";

    try {
      const wantedQuotes = state.mode === "quote" ? 1 : 8;
      const quotes = await getQuotes(wantedQuotes);
      if (token !== state.loadToken) return;

      const sources = quotes.length ? quotes : fallbackTexts();
      if (state.mode === "quote") {
        if (state.setting === "short") {
          state.passage = sources.find((q) => countWords(q) <= 18) || sources[0] || fallbackTexts()[0];
        } else if (state.setting === "long") {
          state.passage = buildPassage(sources, 75);
        } else {
          state.passage = sources.find((q) => countWords(q) >= 8 && countWords(q) <= 35) || sources[0] || fallbackTexts()[1];
        }
      } else {
        const targetWords = state.mode === "words"
          ? Number(state.setting) + 8
          : Math.max(240, Math.ceil(Number(state.setting) * 5.5));
        state.passage = buildPassage(sources, targetWords);
      }

      if (!state.passage || !state.passage.length) state.passage = buildPassage(fallbackTexts(), 180);
      el.textSource.textContent = quotes.length ? "Random public text" : "Offline practice text";
      state.chars = Array.from(state.passage);
      renderPassage();
      prepareSession();
      navigate("practice");
    } catch {
      if (token !== state.loadToken) return;
      state.passage = buildPassage(fallbackTexts(), state.mode === "words" ? Number(state.setting) + 10 : 180);
      state.chars = Array.from(state.passage);
      el.textSource.textContent = "Offline practice text";
      renderPassage();
      prepareSession();
      navigate("practice");
    } finally {
      if (token === state.loadToken) {
        el.startButton.disabled = false;
        el.startButton.querySelector("span:first-child").textContent = "Start typing";
      }
    }
  }

  function renderPassage() {
    const fragment = document.createDocumentFragment();
    state.chars.forEach((character, index) => {
      const span = document.createElement("span");
      span.className = "char";
      span.dataset.index = String(index);
      span.textContent = character;
      fragment.appendChild(span);
    });
    el.typingText.replaceChildren(fragment);
    updateCharacterStates();
  }

  function prepareSession() {
    stopClock();
    state.typed = "";
    state.started = false;
    state.paused = false;
    state.pauseStartedAt = 0;
    state.pausedDuration = 0;
    state.finished = false;
    state.startedAt = 0;
    state.deadline = 0;
    state.elapsedMs = 0;
    state.samples = [];
    state.lastSampleSecond = -1;

    el.typingInput.value = "";
    el.typingInput.disabled = false;
    el.typingInput.maxLength = state.chars.length;
    el.typingStatus.textContent = "Click the typing area to begin";
    el.practiceMessage.textContent = "";
    el.focusStartButton.classList.remove("hidden");
    el.typingCard.classList.remove("is-focused", "is-paused");
    if (el.pauseOverlay) el.pauseOverlay.hidden = true;
    el.pauseButton.textContent = "Pause ‖";
    el.pauseButton.setAttribute("aria-pressed", "false");
    el.pauseButton.disabled = false;
    el.timerLabel.textContent = state.mode === "time" ? "TIME LEFT" : state.mode === "words" ? "WORDS LEFT" : "TIME";
    el.activeModeLabel.textContent = state.mode === "time"
      ? `TIME · ${state.setting === 300 ? "5 MIN" : `${state.setting}S`}`
      : state.mode === "words" ? `WORDS · ${state.setting}` : `QUOTE · ${String(state.setting).toUpperCase()}`;
    updateCharacterStates();
    updateMetrics();
    updateProgress();
  }

  function beginTyping() {
    if (state.finished || state.started) return;
    state.started = true;
    state.paused = false;
    state.pauseStartedAt = 0;
    state.pausedDuration = 0;
    state.startedAt = performance.now();
    state.deadline = state.startedAt + (state.mode === "time" ? Number(state.setting) : MAX_NON_TIME_SECONDS) * 1000;
    el.focusStartButton.classList.add("hidden");
    el.typingCard.classList.add("is-focused");
    el.typingStatus.textContent = "Stay in your rhythm";
    el.pauseButton.disabled = false;
    el.typingInput.disabled = false;
    el.typingInput.focus({ preventScroll: true });
    state.timerId = setInterval(tick, 100);
    tick();
  }

  function togglePause() {
    if (!state.started || state.finished) {
      showToast("Start typing before pausing the session.");
      return;
    }
    if (!state.paused) {
      state.paused = true;
      state.pauseStartedAt = performance.now();
      if (state.timerId !== null) clearInterval(state.timerId);
      state.timerId = null;
      el.typingInput.disabled = true;
      el.typingInput.blur();
      el.typingCard.classList.add("is-paused");
      if (el.pauseOverlay) el.pauseOverlay.hidden = false;
      el.typingStatus.textContent = "Session paused";
      el.pauseButton.textContent = "Resume ▶";
      el.pauseButton.setAttribute("aria-pressed", "true");
      showToast("Session paused. Resume when you are ready.");
      return;
    }
    const now = performance.now();
    const pauseDuration = Math.max(0, now - state.pauseStartedAt);
    state.pausedDuration += pauseDuration;
    state.deadline += pauseDuration;
    state.paused = false;
    state.pauseStartedAt = 0;
    el.typingCard.classList.remove("is-paused");
    if (el.pauseOverlay) el.pauseOverlay.hidden = true;
    el.typingStatus.textContent = "Stay in your rhythm";
    el.pauseButton.textContent = "Pause ‖";
    el.pauseButton.setAttribute("aria-pressed", "false");
    el.typingInput.disabled = false;
    el.typingInput.focus({ preventScroll: true });
    state.timerId = setInterval(tick, 100);
    tick();
  }

  function stopClock() {
    if (state.timerId !== null) clearInterval(state.timerId);
    if (state.sampleId !== null) clearInterval(state.sampleId);
    state.timerId = null;
    state.sampleId = null;
  }

  function currentMetrics() {
    const typed = Array.from(state.typed);
    let correct = 0;
    let errors = 0;
    typed.forEach((character, index) => {
      if (character === state.chars[index]) correct += 1;
      else errors += 1;
    });
    const seconds = state.elapsedMs / 1000;
    const wpm = seconds > 0 ? Math.round((correct / 5) / (seconds / 60)) : 0;
    const accuracy = typed.length ? Math.round((correct / typed.length) * 100) : 100;
    return { correct, errors, typed: typed.length, wpm, accuracy, seconds };
  }

  function formatClock(seconds) {
    const safe = Math.max(0, Math.ceil(seconds));
    const minutes = Math.floor(safe / 60);
    const remainder = safe % 60;
    return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
  }

  function updateMetrics() {
    const metrics = currentMetrics();
    el.wpmValue.textContent = String(metrics.wpm);
    el.accuracyValue.textContent = `${metrics.accuracy}%`;
    el.errorsValue.textContent = String(metrics.errors);

    if (state.mode === "time") {
      const remaining = state.started ? (state.deadline - performance.now()) / 1000 : Number(state.setting);
      el.timerValue.textContent = formatClock(remaining);
    } else if (state.mode === "words") {
      el.timerValue.textContent = String(Math.max(0, Number(state.setting) - completedWords()));
    } else {
      const remaining = state.started ? (state.deadline - performance.now()) / 1000 : MAX_NON_TIME_SECONDS;
      el.timerValue.textContent = formatClock(remaining);
    }
  }

  function updateProgress() {
    let progress = 0;
    if (state.mode === "time") {
      progress = state.started ? Math.min(100, state.elapsedMs / (Number(state.setting) * 1000) * 100) : 0;
    } else if (state.mode === "words") {
      progress = Math.min(100, completedWords() / Number(state.setting) * 100);
    } else {
      progress = state.chars.length ? Array.from(state.typed).length / state.chars.length * 100 : 0;
    }
    el.progressFill.style.width = `${progress}%`;
  }

  function updateCharacterStates() {
    const typed = Array.from(state.typed);
    const spans = el.typingText.children;
    for (let index = 0; index < spans.length; index += 1) {
      const span = spans[index];
      span.className = "char";
      if (index < typed.length) {
        span.classList.add(typed[index] === state.chars[index] ? "correct" : "incorrect");
      } else if (index === typed.length && !state.finished) {
        span.classList.add("current");
      }
    }
  }

  function tick() {
    if (!state.started || state.finished) return;
    if (state.paused) return;
    state.elapsedMs = Math.max(0, performance.now() - state.startedAt - state.pausedDuration);

    const second = Math.floor(state.elapsedMs / 1000);
    if (second !== state.lastSampleSecond) {
      state.lastSampleSecond = second;
      state.samples.push({ second, wpm: currentMetrics().wpm });
    }

    updateMetrics();
    updateProgress();

    if (performance.now() >= state.deadline) {
      finishSession("time");
      return;
    }

    if (state.mode === "words" && completedWords() >= Number(state.setting)) {
      finishSession("target");
      return;
    }

    if (state.mode === "quote" && state.typed.length >= state.chars.length) {
      finishSession("complete");
      return;
    }
  }

  function handleTyping() {
    if (state.finished) return;
    if (!state.started) beginTyping();

    const typedChars = Array.from(el.typingInput.value);
    const maxChars = state.chars.length;
    state.typed = typedChars.slice(0, maxChars).join("");
    if (Array.from(el.typingInput.value).length > maxChars) el.typingInput.value = state.typed;

    updateCharacterStates();
    updateMetrics();
    updateProgress();

    if (state.mode === "words" && completedWords() >= Number(state.setting)) {
      finishSession("target");
    } else if (state.mode === "quote" && Array.from(state.typed).length >= state.chars.length) {
      finishSession("complete");
    }
  }

  function finishSession(reason = "complete") {
    if (state.finished) return;
    state.finished = true;
    if (state.paused && state.pauseStartedAt) state.pausedDuration += Math.max(0, performance.now() - state.pauseStartedAt);
    state.paused = false;
    state.elapsedMs = state.started ? Math.max(0, performance.now() - state.startedAt - state.pausedDuration) : 0;
    stopClock();
    el.typingInput.disabled = true;
    el.typingCard.classList.remove("is-focused", "is-paused");
    el.pauseButton.disabled = true;
    el.pauseButton.textContent = "Pause ‖";
    el.pauseButton.setAttribute("aria-pressed", "false");
    el.focusStartButton.classList.add("hidden");
    el.typingStatus.textContent = "Session complete";
    el.practiceMessage.textContent = reason === "time" ? "Time is up. Your results are ready." : "Nice work. Your results are ready.";

    updateCharacterStates();
    updateMetrics();
    updateProgress();

    const metrics = currentMetrics();
    const result = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      date: new Date().toISOString(),
      mode: state.mode,
      setting: state.setting,
      difficulty: state.difficulty,
      wpm: metrics.wpm,
      accuracy: metrics.accuracy,
      correct: metrics.correct,
      errors: metrics.errors,
      characters: metrics.typed,
      elapsedSeconds: Math.round(metrics.seconds),
      samples: state.samples.slice(),
      missedKeys: Array.from(state.typed).reduce((counts, character, index) => {
        if (character !== state.chars[index]) {
          const expected = String(state.chars[index] || "").toLowerCase();
          if (/^[a-z]$/.test(expected)) counts[expected] = (counts[expected] || 0) + 1;
        }
        return counts;
      }, {})
    };

    state.lastResult = result;
    const history = safeReadHistory();
    history.unshift(result);
    safeSaveHistory(history);
    renderResult(result);
    updateGrowthDashboard();
    if (state.preferences.sound) playCompletionSound();
    navigate("result");
  }

  function capitalize(value) {
    return String(value).charAt(0).toUpperCase() + String(value).slice(1);
  }

  function renderResult(result) {
    const priorHistory = safeReadHistory().filter((item) => item.id !== result.id);
    const previousBest = priorHistory.reduce((best, item) => Math.max(best, item.wpm), 0);
    $("#finalWpm").textContent = String(result.wpm);
    $("#finalAccuracy").textContent = `${result.accuracy}%`;
    $("#finalCorrect").textContent = String(result.correct);
    $("#finalErrors").textContent = String(result.errors);
    $("#finalDuration").textContent = `${result.elapsedSeconds}s`;
    $("#finalCharacters").textContent = String(result.characters);
    $("#resultMode").textContent = capitalize(result.mode);
    $("#resultDifficulty").textContent = capitalize(result.difficulty);
    $("#finalBestWpm").textContent = `${Math.max(result.wpm, previousBest)} WPM`;

    $("#resultComparison").textContent = result.wpm > previousBest && result.wpm > 0
      ? (previousBest > 0 ? `New personal best — ${result.wpm - previousBest} WPM faster.` : "Your first recorded result. Keep building your rhythm.")
      : previousBest > 0 ? `Your personal best is ${previousBest} WPM.` : "Your session has been saved on this device.";
    $("#resultSubtitle").textContent = result.characters > 0
      ? "Consistency is how progress becomes a habit."
      : "Start with a few characters and build from there.";

    renderChart(el.resultChart, result.samples, "Type for a little longer to build your speed graph.");
    $("#insightCorrect").textContent = String(result.correct);
    $("#insightIncorrect").textContent = String(result.errors);
    $("#insightDuration").textContent = `${result.elapsedSeconds} sec`;
    const feedback = result.characters === 0 ? "Start small" : result.accuracy >= 98 ? "Excellent precision" : result.accuracy >= 93 ? "Good control" : "Slow down slightly";
    $("#insightFeedback").textContent = feedback;
    $("#insightMessage").textContent = result.characters === 0
      ? "Try a few characters next time; even a short practice session is useful."
      : result.accuracy >= 97
        ? "Your accuracy is strong. Keep this steady rhythm while gradually building speed."
        : "Try a calmer pace and prioritize correct characters before increasing speed.";
    const missed = Object.entries(result.missedKeys || {}).sort((a, b) => b[1] - a[1]).slice(0, 5);
    $("#missedKeys").textContent = missed.length ? missed.map(([key, count]) => `${key.toUpperCase()} (${count})`).join(" · ") : "None yet";
  }

  function renderChart(container, inputPoints, emptyMessage) {
    const points = (inputPoints || []).filter((point) => Number.isFinite(point.wpm)).slice(-40);
    if (points.length < 2) {
      const message = document.createElement("p");
      message.className = "empty-chart";
      message.textContent = emptyMessage || "Complete more practice to see your graph.";
      container.replaceChildren(message);
      return;
    }

    const width = 640, height = 200, left = 36, right = 12, top = 15, bottom = 27;
    const plotWidth = width - left - right, plotHeight = height - top - bottom;
    const maxWpm = Math.max(20, Math.ceil(Math.max(...points.map((p) => p.wpm)) / 10) * 10);
    const x = (index) => left + index / (points.length - 1) * plotWidth;
    const y = (wpm) => top + plotHeight - Math.max(0, wpm) / maxWpm * plotHeight;
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Typing speed over time");

    for (let i = 0; i <= 4; i += 1) {
      const gy = top + plotHeight * i / 4;
      const grid = document.createElementNS(NS, "line");
      grid.setAttribute("x1", String(left)); grid.setAttribute("x2", String(width - right));
      grid.setAttribute("y1", String(gy)); grid.setAttribute("y2", String(gy));
      grid.setAttribute("stroke", "var(--border)"); grid.setAttribute("stroke-dasharray", "3 5");
      svg.appendChild(grid);

      const label = document.createElementNS(NS, "text");
      label.setAttribute("x", String(left - 8)); label.setAttribute("y", String(gy + 4));
      label.setAttribute("text-anchor", "end"); label.setAttribute("font-size", "10");
      label.setAttribute("fill", "var(--muted)"); label.textContent = String(Math.round(maxWpm * (1 - i / 4)));
      svg.appendChild(label);
    }

    const path = points.map((point, index) => `${index ? "L" : "M"} ${x(index)} ${y(point.wpm)}`).join(" ");
    const area = document.createElementNS(NS, "path");
    area.setAttribute("d", `${path} L ${x(points.length - 1)} ${top + plotHeight} L ${x(0)} ${top + plotHeight} Z`);
    area.setAttribute("fill", "var(--accent-soft)");
    svg.appendChild(area);

    const line = document.createElementNS(NS, "path");
    line.setAttribute("d", path); line.setAttribute("fill", "none");
    line.setAttribute("stroke", "var(--accent)"); line.setAttribute("stroke-width", "2.5");
    line.setAttribute("stroke-linecap", "round"); line.setAttribute("stroke-linejoin", "round");
    svg.appendChild(line);

    points.forEach((point, index) => {
      const circle = document.createElementNS(NS, "circle");
      circle.setAttribute("cx", String(x(index))); circle.setAttribute("cy", String(y(point.wpm)));
      circle.setAttribute("r", index === points.length - 1 ? "4" : "2.5");
      circle.setAttribute("fill", "var(--accent)");
      const title = document.createElementNS(NS, "title");
      title.textContent = `${point.second}s: ${point.wpm} WPM`;
      circle.appendChild(title); svg.appendChild(circle);
    });

    const first = document.createElementNS(NS, "text");
    first.setAttribute("x", String(left)); first.setAttribute("y", String(height - 5));
    first.setAttribute("font-size", "10"); first.setAttribute("fill", "var(--muted)");
    first.textContent = `${points[0].second}s`; svg.appendChild(first);

    const last = document.createElementNS(NS, "text");
    last.setAttribute("x", String(width - right)); last.setAttribute("y", String(height - 5));
    last.setAttribute("text-anchor", "end"); last.setAttribute("font-size", "10");
    last.setAttribute("fill", "var(--muted)"); last.textContent = `${points[points.length - 1].second}s`;
    svg.appendChild(last);
    container.replaceChildren(svg);
  }

  function renderHistory() {
    const history = safeReadHistory();
    const count = history.length;
    const best = history.reduce((max, item) => Math.max(max, item.wpm), 0);
    const average = count ? Math.round(history.reduce((sum, item) => sum + item.wpm, 0) / count) : 0;
    const accuracy = count ? Math.round(history.reduce((sum, item) => sum + item.accuracy, 0) / count) : 0;

    $("#historySessions").textContent = String(count);
    $("#historyBest").innerHTML = `${best} <em>WPM</em>`;
    $("#historyAverage").innerHTML = `${average} <em>WPM</em>`;
    $("#historyAccuracy").innerHTML = `${accuracy}<em>%</em>`;

    const chartPoints = history.slice(0, 20).reverse().map((item, index) => ({ second: index + 1, wpm: item.wpm }));
    renderChart(el.historyChart, chartPoints, "Complete a test to see your progress.");
    renderKeyboardHeatmap(history);

    el.historyTableBody.replaceChildren();
    const filteredHistory = state.historyFilter === "all" ? history : history.filter((item) => item.mode === state.historyFilter);
    filteredHistory.slice(0, 20).forEach((item) => {
      const row = document.createElement("tr");
      const date = new Date(item.date);
      const values = [
        Number.isNaN(date.getTime()) ? "Unknown date" : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }),
        capitalize(item.mode), `${item.wpm} WPM`, `${item.accuracy}%`, capitalize(item.difficulty)
      ];
      values.forEach((value, index) => {
        const cell = document.createElement("td");
        if (index === 2) {
          const strong = document.createElement("strong");
          strong.textContent = value;
          cell.appendChild(strong);
        } else cell.textContent = value;
        row.appendChild(cell);
      });
      el.historyTableBody.appendChild(row);
    });

    el.historyEmpty.classList.toggle("visible", filteredHistory.length === 0);
    $(".table-scroll").style.display = filteredHistory.length === 0 ? "none" : "block";
  }

  function renderKeyboardHeatmap(history) {
    const container = $("#keyboardHeatmap");
    if (!container) return;
    const counts = {};
    history.forEach((item) => Object.entries(item.missedKeys || {}).forEach(([key, value]) => {
      if (/^[a-z]$/.test(key)) counts[key] = (counts[key] || 0) + (Number(value) || 0);
    }));
    const max = Math.max(1, ...Object.values(counts));
    const rows = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
    container.replaceChildren();
    rows.forEach((row, rowIndex) => {
      const line = document.createElement("div");
      line.className = `heatmap-row heatmap-row-${rowIndex + 1}`;
      Array.from(row).forEach((key) => {
        const count = counts[key] || 0;
        const button = document.createElement("span");
        button.className = "heatmap-key";
        button.textContent = key.toUpperCase();
        button.title = `${key.toUpperCase()}: ${count} recorded mistake(s)`;
        button.setAttribute("aria-label", `${key.toUpperCase()}, ${count} recorded mistakes`);
        button.style.setProperty("--error-level", String(count / max));
        if (count > 0) button.classList.add("has-errors");
        line.appendChild(button);
      });
      container.appendChild(line);
    });
    const legend = document.createElement("p");
    legend.className = "heatmap-summary";
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
    legend.textContent = total ? `${total} recorded character mismatch(es) across saved sessions.` : "Complete a test with a few mistakes to start building your accuracy map.";
    container.appendChild(legend);
  }

  function restartSession() {
    if (state.screen !== "practice") {
      startNewSession();
      return;
    }
    prepareSession();
    el.typingInput.focus({ preventScroll: true });
    showToast("Session restarted. Press a key when ready.");
  }

  function exitSession() {
    if (state.started && !state.finished && state.typed.length > 0) {
      if (window.confirm("Finish this session and save your result?")) {
        finishSession("complete");
        return;
      }
    }
    state.loadToken += 1;
    stopClock();
    navigate("home");
  }

  function setTheme(theme) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch {}
    el.themeToggle.textContent = next === "dark" ? "☼" : "☾";
    el.themeToggle.setAttribute("aria-label", next === "dark" ? "Switch to light theme" : "Switch to dark theme");
  }

  function initTheme() {
    let theme = "dark";
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "light" || saved === "dark") theme = saved;
    } catch {}
    setTheme(theme);
  }


  function setAccent(accent) {
    const allowed = ["mint", "violet", "blue", "coral"];
    const next = allowed.includes(accent) ? accent : "blue";
    document.documentElement.dataset.accent = next;
    if (el.accentSelect) el.accentSelect.value = next;
    try { localStorage.setItem(ACCENT_KEY, next); } catch {}
  }

  function initAccent() {
    let accent = "blue";
    try {
      const saved = localStorage.getItem(ACCENT_KEY);
      if (["mint", "violet", "blue", "coral"].includes(saved)) accent = saved;
    } catch {}
    setAccent(accent);
  }

  function safeReadPrefs() {
    try {
      const value = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
      return {
        fontSize: [14, 16, 18, 21].includes(Number(value.fontSize)) ? Number(value.fontSize) : 16,
        caret: ["line", "block", "underline"].includes(value.caret) ? value.caret : "line",
        sound: value.sound === true,
        reducedEffects: value.reducedEffects === true
      };
    } catch { return { fontSize: 16, caret: "line", sound: false, reducedEffects: false }; }
  }

  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(state.preferences)); } catch { showToast("Preferences could not be saved in this browser."); }
  }

  function applyPrefs() {
    document.documentElement.style.setProperty("--typing-font-size", `${state.preferences.fontSize}px`);
    document.documentElement.dataset.caret = state.preferences.caret;
    document.documentElement.classList.toggle("reduce-effects", state.preferences.reducedEffects);
    if (el.typingFontSize) el.typingFontSize.value = String(state.preferences.fontSize);
    if (el.caretStyle) el.caretStyle.value = state.preferences.caret;
    if (el.soundEnabled) el.soundEnabled.checked = state.preferences.sound;
    if (el.reducedEffects) el.reducedEffects.checked = state.preferences.reducedEffects;
  }

  function initPrefs() {
    state.preferences = safeReadPrefs();
    applyPrefs();
    let goal = 10;
    try { const saved = Number(localStorage.getItem(GOAL_KEY)); if ([5, 10, 15, 20, 30].includes(saved)) goal = saved; } catch {}
    if (el.dailyGoalSelect) el.dailyGoalSelect.value = String(goal);
  }

  function localDateKey(value) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function getStreak(history) {
    const days = new Set(history.map((item) => localDateKey(item.date)).filter(Boolean));
    const today = new Date();
    let cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (!days.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    let streak = 0;
    while (days.has(localDateKey(cursor))) { streak += 1; cursor.setDate(cursor.getDate() - 1); }
    return streak;
  }

  function updateGrowthDashboard() {
    const history = safeReadHistory();
    const todayKey = localDateKey(new Date());
    const todaySeconds = history.filter((item) => localDateKey(item.date) === todayKey)
      .reduce((sum, item) => sum + Math.max(0, Number(item.elapsedSeconds) || 0), 0);
    const goal = Number(el.dailyGoalSelect?.value || 10);
    const targetSeconds = goal * 60;
    const percent = Math.min(100, Math.round(todaySeconds / targetSeconds * 100));
    const progress = Math.min(goal, Math.floor(todaySeconds / 60));
    const progressEl = $("#dailyGoalProgress");
    if (progressEl) progressEl.textContent = `${progress} / ${goal} min`;
    const percentEl = $("#dailyGoalPercent");
    if (percentEl) percentEl.textContent = `${percent}%`;
    const fill = $("#dailyGoalFill");
    if (fill) fill.style.width = `${percent}%`;
    const bar = $("#dailyGoalBar");
    if (bar) bar.setAttribute("aria-valuenow", String(percent));
    const message = $("#dailyGoalMessage");
    if (message) message.textContent = percent >= 100 ? "Daily goal complete. Great consistency!" : `${Math.max(0, goal * 60 - todaySeconds) > 0 ? Math.ceil((goal * 60 - todaySeconds) / 60) : 0} more minute(s) to reach today's goal.`;

    const best = history.reduce((max, item) => Math.max(max, Number(item.wpm) || 0), 0);
    const bestAccuracy = history.reduce((max, item) => Math.max(max, Number(item.accuracy) || 0), 0);
    const streak = getStreak(history);
    const streakEl = $("#currentStreak");
    if (streakEl) streakEl.textContent = `${streak}-day streak`;
    const achievements = [
      { icon: "⌨", title: "First steps", description: "Complete your first session", unlocked: history.length >= 1 },
      { icon: "⚡", title: "Finding your pace", description: "Reach 30 WPM in a session", unlocked: best >= 30 },
      { icon: "🎯", title: "Precision player", description: "Reach 98% accuracy", unlocked: bestAccuracy >= 98 },
      { icon: "🔥", title: "Three-day rhythm", description: "Practice on 3 consecutive days", unlocked: streak >= 3 },
      { icon: "🏆", title: "Speed milestone", description: "Reach 60 WPM in a session", unlocked: best >= 60 },
      { icon: "📚", title: "Dedicated learner", description: "Complete 10 sessions", unlocked: history.length >= 10 }
    ];
    if (el.achievementList) {
      el.achievementList.replaceChildren();
      achievements.forEach((achievement) => {
        const item = document.createElement("div");
        item.className = `achievement-item${achievement.unlocked ? " unlocked" : ""}`;
        const icon = document.createElement("span"); icon.className = "achievement-badge"; icon.textContent = achievement.unlocked ? achievement.icon : "🔒";
        const copy = document.createElement("div");
        const title = document.createElement("strong"); title.textContent = achievement.title;
        const description = document.createElement("small"); description.textContent = achievement.description;
        copy.append(title, description); item.append(icon, copy); el.achievementList.appendChild(item);
      });
    }
  }

  function playCompletionSound() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      const context = new AudioContextClass();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine"; oscillator.frequency.value = 660;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.06, context.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.22);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(); oscillator.stop(context.currentTime + 0.23);
      oscillator.onended = () => context.close();
    } catch { /* Audio is optional; never interrupt a result flow. */ }
  }

  async function shareResult() {
    const result = state.lastResult;
    if (!result) { showToast("Complete a session before sharing a result."); return; }
    const message = `My Keyflow typing result: ${result.wpm} WPM, ${result.accuracy}% accuracy, ${result.errors} errors. Practice mode: ${capitalize(result.mode)}. #KeyflowTyping`;
    try {
      if (navigator.share) { await navigator.share({ title: "My Keyflow typing result", text: message }); }
      else if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(message); showToast("Result copied. Share it anywhere you like."); }
      else { window.prompt("Copy your typing result:", message); }
    } catch (error) {
      if (error && error.name !== "AbortError") showToast("Could not open the share dialog on this device.");
    }
  }

  function exportHistoryCSV() {
    const history = safeReadHistory();
    if (!history.length) { showToast("Complete a test before exporting history."); return; }
    const columns = ["date", "mode", "setting", "difficulty", "wpm", "accuracy", "correct", "errors", "characters", "elapsedSeconds"];
    const escapeCSV = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const lines = [columns.join(","), ...history.map((item) => columns.map((key) => escapeCSV(item[key])).join(","))];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = `keyflow-history-${localDateKey(new Date())}.csv`;
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    showToast("Your practice history has been exported.");
  }

  function clearHistory() {
    if (!safeReadHistory().length) {
      showToast("There is no history to clear.");
      return;
    }
    if (!window.confirm("Clear all saved typing sessions? This cannot be undone.")) return;
    try {
      localStorage.removeItem(HISTORY_KEY);
      renderHistory();
      updateGrowthDashboard();
      showToast("Typing history cleared.");
    } catch {
      showToast("Could not clear browser history.");
    }
  }

  // Navigation and setup
  el.navButtons.forEach((button) => button.addEventListener("click", () => navigate(button.dataset.screen)));
  $("#homeLink").addEventListener("click", (event) => {
    event.preventDefault();
    if (state.screen === "practice" && state.started && !state.finished) exitSession();
    else navigate("home");
  });
  el.modeButtons.forEach((button) => button.addEventListener("click", () => selectMode(button.dataset.mode)));
  el.settingSelect.addEventListener("change", () => {
    state.setting = ["short", "medium", "long"].includes(el.settingSelect.value) ? el.settingSelect.value : Number(el.settingSelect.value);
  });
  el.difficultySelect.addEventListener("change", () => { state.difficulty = el.difficultySelect.value; });
  el.startButton.addEventListener("click", startNewSession);
  el.themeToggle.addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
  el.accentSelect.addEventListener("change", () => setAccent(el.accentSelect.value));
  el.dailyGoalSelect?.addEventListener("change", () => {
    try { localStorage.setItem(GOAL_KEY, String(el.dailyGoalSelect.value)); } catch {}
    updateGrowthDashboard();
  });
  el.typingFontSize?.addEventListener("change", () => { state.preferences.fontSize = Number(el.typingFontSize.value); savePrefs(); applyPrefs(); });
  el.caretStyle?.addEventListener("change", () => { state.preferences.caret = el.caretStyle.value; savePrefs(); applyPrefs(); });
  el.soundEnabled?.addEventListener("change", () => { state.preferences.sound = el.soundEnabled.checked; savePrefs(); });
  el.reducedEffects?.addEventListener("change", () => { state.preferences.reducedEffects = el.reducedEffects.checked; savePrefs(); applyPrefs(); });
  el.historyModeFilter?.addEventListener("change", () => { state.historyFilter = el.historyModeFilter.value; renderHistory(); });
  $("#exportHistoryButton")?.addEventListener("click", exportHistoryCSV);
  $("#shareResultButton")?.addEventListener("click", shareResult);
  el.resumeOverlayButton?.addEventListener("click", togglePause);

  // Typing controls
  el.focusStartButton.addEventListener("click", () => { beginTyping(); });
  el.typingStage.addEventListener("click", () => {
    if (!state.finished) {
      if (!state.started) beginTyping();
      el.typingInput.focus({ preventScroll: true });
    }
  });
  el.typingInput.addEventListener("input", handleTyping);
  el.typingInput.addEventListener("paste", (event) => { event.preventDefault(); showToast("Paste is disabled during a typing test."); });
  el.typingInput.addEventListener("drop", (event) => event.preventDefault());

  document.addEventListener("keydown", (event) => {
    if (state.screen !== "practice" || state.finished) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "p") {
      event.preventDefault();
      togglePause();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "r") {
      event.preventDefault();
      restartSession();
      return;
    }
    if (state.paused && event.key === "Escape") {
      event.preventDefault();
      exitSession();
      return;
    }
    if (state.paused) {
      if (event.key === "Enter") { event.preventDefault(); togglePause(); }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      exitSession();
      return;
    }
    if (!state.started && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      beginTyping();
      el.typingInput.focus({ preventScroll: true });
      el.typingInput.value = event.key;
      handleTyping();
    }
  });

  $("#restartButton").addEventListener("click", restartSession);
  el.pauseButton.addEventListener("click", togglePause);
  $("#exitPracticeButton").addEventListener("click", exitSession);
  $("#finishEarlyButton").addEventListener("click", () => {
    if (state.started) finishSession("complete");
    else showToast("Start typing first to finish a session.");
  });

  // Result/history actions
  $("#tryAgainButton").addEventListener("click", startNewSession);
  $("#homeButton").addEventListener("click", () => navigate("home"));
  $("#viewHistoryButton").addEventListener("click", () => navigate("history"));
  $("#historyHomeButton").addEventListener("click", () => navigate("home"));
  $("#emptyHistoryStartButton").addEventListener("click", () => navigate("home"));
  $("#clearHistoryButton").addEventListener("click", clearHistory);

  initTheme();
  initAccent();
  initPrefs();
  selectMode("time");
  updateGrowthDashboard();
  navigate("home");
})();
