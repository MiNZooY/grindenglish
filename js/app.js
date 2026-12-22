import { loadManifest, loadUnitQuestions, loadAllUnits } from "./data.js";

const STORAGE_WRONG_KEY = "en11_wrong_question_ids_v1";
const STORAGE_SCORES_KEY = "en11_best_scores_v1";
const LETTERS = ["A", "B", "C", "D"];

const TYPE_LABELS = {
  pronunciation: "Phát âm (Pronunciation)",
  stress: "Trọng âm (Stress)",
  mcq: "Từ vựng & Ngữ pháp",
  arrangement: "Sắp xếp câu / Đoạn văn"
};

const state = {
  manifest: null,
  allQuestionsCache: [],
  mode: "practice",
  shuffleQuestions: true,
  shuffleOptions: true,
  activeQuiz: null,
  timerHandle: null,
  reviewFilter: "all"
};

const el = {
  appTitle: document.getElementById("appTitle"),
  appSubtitle: document.getElementById("appSubtitle"),
  brandHomeBtn: document.getElementById("brandHomeBtn"),
  btnBackHome: document.getElementById("btnBackHome"),
  statusBanner: document.getElementById("statusBanner"),

  homeView: document.getElementById("homeView"),
  quizView: document.getElementById("quizView"),
  resultView: document.getElementById("resultView"),

  modePracticeBtn: document.getElementById("modePracticeBtn"),
  modeExamBtn: document.getElementById("modeExamBtn"),
  chkShuffleQuestions: document.getElementById("chkShuffleQuestions"),
  chkShuffleOptions: document.getElementById("chkShuffleOptions"),

  mixCountSelect: document.getElementById("mixCountSelect"),
  btnStartMix: document.getElementById("btnStartMix"),
  wrongCountText: document.getElementById("wrongCountText"),
  btnStartWrong: document.getElementById("btnStartWrong"),
  btnClearWrong: document.getElementById("btnClearWrong"),
  unitGrid: document.getElementById("unitGrid"),

  quizTitle: document.getElementById("quizTitle"),
  quizModeBadge: document.getElementById("quizModeBadge"),
  quizProgressText: document.getElementById("quizProgressText"),
  quizTimer: document.getElementById("quizTimer"),
  progressBar: document.getElementById("progressBar"),
  singleQuestionCard: document.getElementById("singleQuestionCard"),
  allQuestionsList: document.getElementById("allQuestionsList"),
  questionTypeTag: document.getElementById("questionTypeTag"),
  questionUnitTag: document.getElementById("questionUnitTag"),
  questionText: document.getElementById("questionText"),
  sentencesBox: document.getElementById("sentencesBox"),
  optionsList: document.getElementById("optionsList"),
  explanationBox: document.getElementById("explanationBox"),
  explanationText: document.getElementById("explanationText"),
  btnPrev: document.getElementById("btnPrev"),
  btnNext: document.getElementById("btnNext"),
  btnSubmitQuiz: document.getElementById("btnSubmitQuiz"),
  btnFinishEarly: document.getElementById("btnFinishEarly"),
  questionNavigator: document.getElementById("questionNavigator"),

  resultHeading: document.getElementById("resultHeading"),
  resultScore: document.getElementById("resultScore"),
  resultPercent: document.getElementById("resultPercent"),
  resultMeta: document.getElementById("resultMeta"),
  btnCopyResult: document.getElementById("btnCopyResult"),
  btnRetryWrongFromResult: document.getElementById("btnRetryWrongFromResult"),
  btnRetrySame: document.getElementById("btnRetrySame"),
  btnResultHome: document.getElementById("btnResultHome"),
  copyFeedback: document.getElementById("copyFeedback"),
  filterAllBtn: document.getElementById("filterAllBtn"),
  filterWrongBtn: document.getElementById("filterWrongBtn"),
  reviewList: document.getElementById("reviewList")
};

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderSafeUnderline(str) {
  return escapeHtml(str)
    .replace(/&lt;u&gt;/gi, "<u>")
    .replace(/&lt;\/u&gt;/gi, "</u>");
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatTime(totalSec) {
  const m = Math.floor(totalSec / 60).toString().padStart(2, "0");
  const s = (totalSec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function getWrongIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_WRONG_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveWrongIds(ids) {
  try {
    localStorage.setItem(STORAGE_WRONG_KEY, JSON.stringify([...new Set(ids)]));
  } catch {}
}

function getBestScores() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_SCORES_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveBestScore(quizId, score, total) {
  if (!quizId || total <= 0) return;
  const scores = getBestScores();
  const pct = Math.round((score / total) * 100);
  if (!scores[quizId] || pct > scores[quizId].pct) {
    scores[quizId] = { score, total, pct };
    try {
      localStorage.setItem(STORAGE_SCORES_KEY, JSON.stringify(scores));
    } catch {}
  }
}

function showBanner(msg) {
  el.statusBanner.textContent = msg;
  el.statusBanner.classList.remove("hidden");
}

function hideBanner() {
  el.statusBanner.classList.add("hidden");
}

function switchView(name) {
  el.homeView.classList.toggle("hidden", name !== "home");
  el.quizView.classList.toggle("hidden", name !== "quiz");
  el.resultView.classList.toggle("hidden", name !== "result");
  el.btnBackHome.classList.toggle("hidden", name === "home");
  if (name === "home") {
    stopTimer();
    renderHomeStats();
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function init() {
  bindEvents();

  if (window.location.protocol === "file:") {
    showBanner("Trình duyệt chặn đọc file JSON khi mở trực tiếp (file://). Hãy chạy 'python3 -m http.server 8000' hoặc đẩy lên GitHub Pages.");
    return;
  }

  try {
    state.manifest = await loadManifest();
    el.appTitle.textContent = state.manifest.appTitle || "Ôn Tập Tiếng Anh Lớp 11";
    el.appSubtitle.textContent = state.manifest.subtitle || "";
    document.title = el.appTitle.textContent;

    state.allQuestionsCache = await loadAllUnits(state.manifest.units);
    renderHomeStats();
    hideBanner();
  } catch (err) {
    showBanner(`Lỗi tải dữ liệu: ${err.message}`);
  }
}

function renderUnitCards() {
  const scores = getBestScores();
  el.unitGrid.innerHTML = "";

  for (const unit of state.manifest.units) {
    const unitQuestions = state.allQuestionsCache.filter((q) => q.unitId === unit.id);
    const hasData = unitQuestions.length > 0;
    const best = scores[unit.id];
    const bestText = best ? `Cao nhất: ${best.score}/${best.total} (${best.pct}%)` : "Chưa làm";

    const card = document.createElement("div");
    card.className = "card unit-card";
    card.innerHTML = `
      <div>
        <h3>${escapeHtml(unit.title)}</h3>
        <p>${escapeHtml(unit.description || "")}</p>
      </div>
      <div>
        <div class="unit-meta">
          <span>${hasData ? `${unitQuestions.length} câu hỏi` : "Chưa có dữ liệu"}</span>
          <span>${escapeHtml(bestText)}</span>
        </div>
        <div style="margin-top: 12px;">
          <button class="btn btn-primary" style="width: 100%;" type="button" ${hasData ? "" : "disabled"}>
            ${hasData ? "Bắt đầu làm bài" : "Chờ thêm file JSON"}
          </button>
        </div>
      </div>
    `;

    if (hasData) {
      card.querySelector("button").addEventListener("click", () => startUnitQuiz(unit));
    }
    el.unitGrid.appendChild(card);
  }
}

function renderHomeStats() {
  if (!state.manifest) return;
  const wrongIds = getWrongIds();
  const validWrong = wrongIds.filter((id) => state.allQuestionsCache.some((q) => q.id === id));

  el.btnStartMix.disabled = state.allQuestionsCache.length === 0;

  if (validWrong.length > 0) {
    el.wrongCountText.textContent = `Đang có ${validWrong.length} câu làm sai cần ôn lại.`;
    el.btnStartWrong.disabled = false;
    el.btnClearWrong.disabled = false;
  } else {
    el.wrongCountText.textContent = "Chưa có câu sai nào được lưu trên máy này.";
    el.btnStartWrong.disabled = true;
    el.btnClearWrong.disabled = true;
  }
  renderUnitCards();
}

function prepareQuizQuestions(rawQuestions) {
  let list = rawQuestions.map((q) => ({ ...q }));
  if (state.shuffleQuestions) list = shuffleArray(list);

  return list.map((q) => {
    const indexedOptions = q.options.map((text, idx) => ({ text, isCorrect: idx === q.answer }));
    const finalOptions = state.shuffleOptions ? shuffleArray(indexedOptions) : indexedOptions;
    return {
      ...q,
      displayOptions: finalOptions.map((o) => o.text),
      displayAnswer: finalOptions.findIndex((o) => o.isCorrect)
    };
  });
}

async function startUnitQuiz(unitMeta) {
  try {
    const raw = await loadUnitQuestions(unitMeta);
    launchQuiz(unitMeta.id, unitMeta.title, raw);
  } catch (err) {
    showBanner(`Không thể mở ${unitMeta.title}: ${err.message}`);
  }
}

function startMixedQuiz() {
  if (!state.allQuestionsCache.length) return;
  const val = el.mixCountSelect.value;
  let pool = shuffleArray(state.allQuestionsCache);
  if (val !== "all") pool = pool.slice(0, Math.min(parseInt(val, 10), pool.length));
  launchQuiz("mixed", `Trộn đề tổng hợp (${pool.length} câu)`, pool);
}

function startWrongQuiz(specificIds = null) {
  const ids = specificIds || getWrongIds();
  const pool = state.allQuestionsCache.filter((q) => ids.includes(q.id));
  if (!pool.length) return;
  launchQuiz("wrong_review", `Ôn lại câu sai (${pool.length} câu)`, pool);
}

function launchQuiz(quizId, title, rawQuestions) {
  if (!rawQuestions.length) return;
  hideBanner();

  state.activeQuiz = {
    id: quizId,
    title,
    rawQuestions,
    questions: prepareQuizQuestions(rawQuestions),
    currentIndex: 0,
    answers: {},
    elapsedSec: 0
  };

  el.quizTitle.textContent = title;
  el.quizModeBadge.textContent = state.mode === "practice" ? "Chế độ: Luyện tập" : "Chế độ: Thi thử";

  const isPractice = state.mode === "practice";
  el.singleQuestionCard.classList.toggle("hidden", isPractice);
  el.allQuestionsList.classList.toggle("hidden", !isPractice);

  startTimer();
  switchView("quiz");

  if (isPractice) {
    renderAllQuestions();
  } else {
    renderCurrentQuestion();
  }
}

function startTimer() {
  stopTimer();
  el.quizTimer.textContent = "00:00";
  state.timerHandle = setInterval(() => {
    if (!state.activeQuiz) return;
    state.activeQuiz.elapsedSec += 1;
    el.quizTimer.textContent = formatTime(state.activeQuiz.elapsedSec);
  }, 1000);
}

function stopTimer() {
  if (state.timerHandle) {
    clearInterval(state.timerHandle);
    state.timerHandle = null;
  }
}

/* ---------- Chế độ Thi thử (1 câu/màn hình) ---------- */

function renderCurrentQuestion() {
  const quiz = state.activeQuiz;
  if (!quiz) return;

  const idx = quiz.currentIndex;
  const total = quiz.questions.length;
  const q = quiz.questions[idx];
  const selected = quiz.answers[idx];

  el.quizProgressText.textContent = `Câu ${idx + 1} / ${total}`;
  el.progressBar.style.width = `${((idx + 1) / total) * 100}%`;
  el.questionTypeTag.textContent = TYPE_LABELS[q.type] || "Trắc nghiệm";
  el.questionUnitTag.textContent = q.unitTitle || "";
  el.questionText.textContent = `Câu ${idx + 1}. ${q.question}`;

  if (q.sentences && q.sentences.length > 0) {
    el.sentencesBox.innerHTML = q.sentences.map((s) => `<p>${escapeHtml(s)}</p>`).join("");
    el.sentencesBox.classList.remove("hidden");
  } else {
    el.sentencesBox.innerHTML = "";
    el.sentencesBox.classList.add("hidden");
  }

  el.optionsList.innerHTML = "";
  q.displayOptions.forEach((optText, optIdx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option-btn";
    if (selected === optIdx) btn.classList.add("selected");

    const renderedText = q.type === "pronunciation" ? renderSafeUnderline(optText) : escapeHtml(optText);
    btn.innerHTML = `
      <span class="option-letter">${LETTERS[optIdx]}</span>
      <span class="option-content">${renderedText}</span>
    `;
    btn.addEventListener("click", () => handleSelectOption(optIdx));
    el.optionsList.appendChild(btn);
  });

  el.explanationBox.classList.add("hidden");

  el.btnPrev.disabled = idx === 0;
  const isLast = idx === total - 1;
  el.btnNext.classList.toggle("hidden", isLast);
  el.btnSubmitQuiz.classList.toggle("hidden", !isLast);

  renderNavigator();
}

function handleSelectOption(optIdx) {
  const quiz = state.activeQuiz;
  if (!quiz) return;
  quiz.answers[quiz.currentIndex] = optIdx;
  renderCurrentQuestion();
}

/* ---------- Chế độ Luyện tập (Hiện toàn bộ câu hỏi) ---------- */

function updatePracticeProgress() {
  const quiz = state.activeQuiz;
  if (!quiz) return;
  const total = quiz.questions.length;
  const answered = Object.keys(quiz.answers).length;
  el.quizProgressText.textContent = `Đã làm ${answered} / ${total} câu`;
  el.progressBar.style.width = `${(answered / total) * 100}%`;
}

function populatePracticeCard(card, i) {
  const quiz = state.activeQuiz;
  const q = quiz.questions[i];
  const selected = quiz.answers[i];
  const isAnswered = selected !== undefined;

  const sentencesHtml =
    q.sentences && q.sentences.length > 0
      ? `<div class="sentences-box">${q.sentences.map((s) => `<p>${escapeHtml(s)}</p>`).join("")}</div>`
      : "";

  const explanationHtml =
    isAnswered && q.explanation
      ? `<div class="explanation-box"><strong>Giải thích:</strong> ${escapeHtml(q.explanation)}</div>`
      : "";

  card.innerHTML = `
    <div class="question-top">
      <span class="type-tag">${escapeHtml(TYPE_LABELS[q.type] || "Trắc nghiệm")}</span>
      <span class="unit-tag">${escapeHtml(q.unitTitle || "")}</span>
    </div>
    <div class="question-text">Câu ${i + 1}. ${escapeHtml(q.question)}</div>
    ${sentencesHtml}
    <div class="options-list"></div>
    ${explanationHtml}
  `;

  const optContainer = card.querySelector(".options-list");
  q.displayOptions.forEach((optText, optIdx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option-btn";

    if (isAnswered) {
      btn.disabled = true;
      if (optIdx === q.displayAnswer) btn.classList.add("correct");
      else if (optIdx === selected) btn.classList.add("wrong");
    }

    const renderedText = q.type === "pronunciation" ? renderSafeUnderline(optText) : escapeHtml(optText);
    btn.innerHTML = `
      <span class="option-letter">${LETTERS[optIdx]}</span>
      <span class="option-content">${renderedText}</span>
    `;
    btn.addEventListener("click", () => handlePracticeSelect(i, optIdx));
    optContainer.appendChild(btn);
  });
}

function renderAllQuestions() {
  const quiz = state.activeQuiz;
  if (!quiz) return;
  el.allQuestionsList.innerHTML = "";

  quiz.questions.forEach((_, i) => {
    const card = document.createElement("div");
    card.id = `practice-q-${i}`;
    card.className = "card question-card";
    populatePracticeCard(card, i);
    el.allQuestionsList.appendChild(card);
  });

  const finishBtn = document.createElement("button");
  finishBtn.type = "button";
  finishBtn.className = "btn btn-success";
  finishBtn.style.width = "100%";
  finishBtn.textContent = "Hoàn thành & Xem tổng kết điểm";
  finishBtn.addEventListener("click", finishQuiz);
  el.allQuestionsList.appendChild(finishBtn);

  updatePracticeProgress();
  renderNavigator();
}

function handlePracticeSelect(qIdx, optIdx) {
  const quiz = state.activeQuiz;
  if (!quiz || quiz.answers[qIdx] !== undefined) return;
  quiz.answers[qIdx] = optIdx;
  quiz.currentIndex = qIdx;

  const card = document.getElementById(`practice-q-${qIdx}`);
  if (card) populatePracticeCard(card, qIdx);

  updatePracticeProgress();
  renderNavigator();
}

/* ---------- Bảng danh sách câu hỏi ---------- */

function renderNavigator() {
  const quiz = state.activeQuiz;
  el.questionNavigator.innerHTML = "";

  quiz.questions.forEach((q, i) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "nav-dot";
    dot.textContent = String(i + 1);
    if (i === quiz.currentIndex) dot.classList.add("current");

    const ans = quiz.answers[i];
    if (ans !== undefined) {
      if (state.mode === "practice") {
        dot.classList.add(ans === q.displayAnswer ? "correct" : "wrong");
      } else {
        dot.classList.add("answered");
      }
    }

    dot.addEventListener("click", () => {
      quiz.currentIndex = i;
      if (state.mode === "practice") {
        const target = document.getElementById(`practice-q-${i}`);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
        renderNavigator();
      } else {
        renderCurrentQuestion();
      }
    });
    el.questionNavigator.appendChild(dot);
  });
}

/* ---------- Nộp bài & Kết quả ---------- */

function finishQuiz() {
  const quiz = state.activeQuiz;
  if (!quiz) return;

  const unanswered = quiz.questions.length - Object.keys(quiz.answers).length;
  if (unanswered > 0 && state.mode === "exam") {
    if (!window.confirm(`Bạn còn ${unanswered} câu chưa chọn đáp án. Vẫn nộp bài chứ?`)) return;
  }

  stopTimer();

  let correctCount = 0;
  const currentWrongIds = [];
  const currentCorrectIds = [];

  quiz.questions.forEach((q, i) => {
    if (quiz.answers[i] === q.displayAnswer) {
      correctCount += 1;
      currentCorrectIds.push(q.id);
    } else {
      currentWrongIds.push(q.id);
    }
  });

  const updatedWrong = getWrongIds()
    .filter((id) => !currentCorrectIds.includes(id))
    .concat(currentWrongIds);
  saveWrongIds(updatedWrong);

  if (quiz.id !== "mixed" && quiz.id !== "wrong_review") {
    saveBestScore(quiz.id, correctCount, quiz.questions.length);
  }

  const total = quiz.questions.length;
  const pct = Math.round((correctCount / total) * 100);

  el.resultHeading.textContent = `Kết quả: ${quiz.title}`;
  el.resultScore.textContent = `${correctCount}/${total}`;
  el.resultPercent.textContent = `${pct}%`;
  el.resultMeta.textContent = `Thời gian làm bài: ${formatTime(quiz.elapsedSec)} · Chế độ: ${
    state.mode === "practice" ? "Luyện tập" : "Thi thử"
  }`;

  el.btnRetryWrongFromResult.classList.toggle("hidden", currentWrongIds.length === 0);
  el.btnRetryWrongFromResult.dataset.wrongIds = JSON.stringify(currentWrongIds);
  el.copyFeedback.classList.add("hidden");

  state.reviewFilter = "all";
  el.filterAllBtn.classList.add("active");
  el.filterWrongBtn.classList.remove("active");
  renderReviewList();
  switchView("result");
}

function renderReviewList() {
  const quiz = state.activeQuiz;
  if (!quiz) return;
  el.reviewList.innerHTML = "";
  let shownCount = 0;

  quiz.questions.forEach((q, i) => {
    const ans = quiz.answers[i];
    const isCorrect = ans === q.displayAnswer;
    if (state.reviewFilter === "wrong" && isCorrect) return;
    shownCount += 1;

    const chosenText = ans !== undefined ? `${LETTERS[ans]}. ${q.displayOptions[ans]}` : "Chưa chọn";
    const correctText = `${LETTERS[q.displayAnswer]}. ${q.displayOptions[q.displayAnswer]}`;
    const formatOpt = (t) => (q.type === "pronunciation" ? renderSafeUnderline(t) : escapeHtml(t));

    const item = document.createElement("div");
    item.className = `card review-item ${isCorrect ? "is-correct" : "is-wrong"}`;
    item.innerHTML = `
      <div class="review-q">Câu ${i + 1}: ${escapeHtml(q.question)}</div>
      <div class="review-ans">Bạn chọn: <strong>${formatOpt(chosenText)}</strong> ${isCorrect ? "✅" : "❌"}</div>
      ${!isCorrect ? `<div class="review-ans">Đáp án đúng: <strong>${formatOpt(correctText)}</strong></div>` : ""}
      ${q.explanation ? `<div class="review-exp"><strong>Giải thích:</strong> ${escapeHtml(q.explanation)}</div>` : ""}
    `;
    el.reviewList.appendChild(item);
  });

  if (shownCount === 0) {
    el.reviewList.innerHTML = `<div class="card">Xuất sắc! Không có câu sai nào trong bài này.</div>`;
  }
}

async function copyResultReport() {
  const quiz = state.activeQuiz;
  if (!quiz) return;
  const total = quiz.questions.length;
  let correct = 0;
  quiz.questions.forEach((q, i) => {
    if (quiz.answers[i] === q.displayAnswer) correct += 1;
  });
  const pct = Math.round((correct / total) * 100);
  const report = [
    "[Báo cáo ôn tập Tiếng Anh 11]",
    `Bài làm: ${quiz.title}`,
    `Điểm số: ${correct}/${total} (${pct}%)`,
    `Thời gian: ${formatTime(quiz.elapsedSec)}`,
    `Chế độ: ${state.mode === "practice" ? "Luyện tập" : "Thi thử"}`
  ].join("\n");

  try {
    await navigator.clipboard.writeText(report);
    el.copyFeedback.textContent = "Đã copy báo cáo kết quả! Học sinh có thể dán gửi qua Zalo/Messenger.";
    el.copyFeedback.classList.remove("hidden");
  } catch {
    window.prompt("Copy đoạn báo cáo dưới đây:", report);
  }
}

function bindEvents() {
  el.brandHomeBtn.addEventListener("click", () => switchView("home"));
  el.btnBackHome.addEventListener("click", () => switchView("home"));
  el.btnResultHome.addEventListener("click", () => switchView("home"));

  el.modePracticeBtn.addEventListener("click", () => {
    state.mode = "practice";
    el.modePracticeBtn.classList.add("active");
    el.modeExamBtn.classList.remove("active");
  });

  el.modeExamBtn.addEventListener("click", () => {
    state.mode = "exam";
    el.modeExamBtn.classList.add("active");
    el.modePracticeBtn.classList.remove("active");
  });

  el.chkShuffleQuestions.addEventListener("change", (e) => {
    state.shuffleQuestions = e.target.checked;
  });

  el.chkShuffleOptions.addEventListener("change", (e) => {
    state.shuffleOptions = e.target.checked;
  });

  el.btnStartMix.addEventListener("click", startMixedQuiz);
  el.btnStartWrong.addEventListener("click", () => startWrongQuiz());
  el.btnClearWrong.addEventListener("click", () => {
    if (window.confirm("Xóa toàn bộ danh sách câu làm sai đã lưu?")) {
      saveWrongIds([]);
      renderHomeStats();
    }
  });

  el.btnPrev.addEventListener("click", () => {
    if (state.activeQuiz && state.activeQuiz.currentIndex > 0) {
      state.activeQuiz.currentIndex -= 1;
      renderCurrentQuestion();
    }
  });

  el.btnNext.addEventListener("click", () => {
    if (state.activeQuiz && state.activeQuiz.currentIndex < state.activeQuiz.questions.length - 1) {
      state.activeQuiz.currentIndex += 1;
      renderCurrentQuestion();
    }
  });

  el.btnSubmitQuiz.addEventListener("click", finishQuiz);
  el.btnFinishEarly.addEventListener("click", finishQuiz);
  el.btnCopyResult.addEventListener("click", copyResultReport);

  el.btnRetrySame.addEventListener("click", () => {
    if (state.activeQuiz) {
      launchQuiz(state.activeQuiz.id, state.activeQuiz.title, state.activeQuiz.rawQuestions);
    }
  });

  el.btnRetryWrongFromResult.addEventListener("click", () => {
    const ids = JSON.parse(el.btnRetryWrongFromResult.dataset.wrongIds || "[]");
    startWrongQuiz(ids);
  });

  el.filterAllBtn.addEventListener("click", () => {
    state.reviewFilter = "all";
    el.filterAllBtn.classList.add("active");
    el.filterWrongBtn.classList.remove("active");
    renderReviewList();
  });

  el.filterWrongBtn.addEventListener("click", () => {
    state.reviewFilter = "wrong";
    el.filterWrongBtn.classList.add("active");
    el.filterAllBtn.classList.remove("active");
    renderReviewList();
  });
}

init();
