(() => {
  'use strict';
  const bank = window.QUIZ_BANK;
  const $ = (id) => document.getElementById(id);
  if (!bank || !Array.isArray(bank.network) || !Array.isArray(bank.computer) || bank.network.length !== 75 || bank.computer.length !== 75) {
    document.body.insertAdjacentHTML('afterbegin', '<div style="background:#ffe4e7;color:#94263d;padding:16px;text-align:center">題庫未完整載入。請確認 index.html 與 questions.js 放在同一個資料夾。</div>');
    return;
  }
  const TOTAL = 75;
  const storageKey = 'cc-quiz-planet-session-v1';
  const recordKey = 'cc-quiz-planet-records-v1';
  const musicKey = 'cc-quiz-planet-music-v1';
  const volumeKey = 'cc-quiz-planet-volume-v1';
  const subjectNames = { network: '廣域網路', computer: '計算機概論' };
  const $music = $('bgMusic');
  let session = null;
  let activeView = 'homeView';
  let toastTimeout;
  let musicWanted = readPlain(musicKey) !== 'off';
  const allBank = {
    network: Object.fromEntries(bank.network.map(q => [q.id, q])),
    computer: Object.fromEntries(bank.computer.map(q => [q.id, q]))
  };
  function readPlain(key) { try { return localStorage.getItem(key); } catch (_err) { return null; } }
  function writePlain(key, value) { try { localStorage.setItem(key, value); } catch (_err) { /* private browser mode */ } }
  function readJson(key, fallback) { try { return JSON.parse(readPlain(key)) || fallback; } catch (_err) { return fallback; } }
  function textSafe(text) { return String(text ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;'); }
  function randint(max) {
    if (globalThis.crypto && typeof crypto.getRandomValues === 'function') {
      const bucket = new Uint32Array(1);
      const limit = Math.floor(4294967296 / max) * max;
      do { crypto.getRandomValues(bucket); } while (bucket[0] >= limit);
      return bucket[0] % max;
    }
    return Math.floor(Math.random() * max);
  }
  function shuffled(items) {
    const a = [...items];
    for (let i = a.length - 1; i > 0; i--) { const j = randint(i+1); [a[i],a[j]] = [a[j],a[i]]; }
    return a;
  }
  function showToast(message) {
    const toast = $('toast'); toast.textContent = message;
    toast.classList.add('visible');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toast.classList.remove('visible'), 2500);
  }
  function view(id) {
    activeView = id;
    document.querySelectorAll('.view').forEach(el => el.classList.toggle('active', el.id === id));
    $('headerCaption').textContent = id === 'homeView' ? '你的知識冒險基地' : id === 'subjectsView' ? '選擇你的挑戰' : subjectNames[session.subject] + ' · 練習中';
    closeMobileNav();
    window.scrollTo({top: 0, behavior:'instant'});
    if (id === 'subjectsView') refreshRecords();
    if (id === 'homeView') updateContinue();
  }
  function saveSession() { if (session) writePlain(storageKey, JSON.stringify(session)); }
  function validStoredSession(s) {
    if (!s || !subjectNames[s.subject] || !Array.isArray(s.order) || s.order.length !== TOTAL || !s.choiceOrders || !s.answers) return false;
    if (new Set(s.order).size !== TOTAL || s.order.some(id => !allBank[s.subject][id])) return false;
    for (const id of s.order) {
      const arr = s.choiceOrders[id];
      if (!Array.isArray(arr) || arr.length !== 4 || [...arr].sort().join() !== '0,1,2,3') return false;
      if (Object.hasOwn(s.answers,id) && ![0,1,2,3].includes(s.answers[id])) return false;
    }
    if (s.subject === 'network' && (s.order.slice(0,25).some(id=>!allBank.network[id].must) || s.order.slice(25).some(id=>allBank.network[id].must))) return false;
    return true;
  }
  function updateContinue() {
    const btn = $('continueBtn'); const stored = readJson(storageKey,null);
    btn.hidden = !validStoredSession(stored);
    if (!btn.hidden) btn.textContent = stored.submitted ? '↪ 查看上次成績' : '↪ 繼續上次進度';
  }
  function refreshRecords() {
    const records = readJson(recordKey,{});
    for (const key of ['network','computer']) {
      const record = records[key];
      $(key+'Best').textContent = record ? `🏆 最佳紀錄 ${record.best} / 75 · 已挑戰 ${record.attempts} 次` : '✨ 還沒有紀錄，來成為第一位挑戰者！';
    }
  }
  function startFresh(subject) {
    if (!subjectNames[subject]) return;
    const items = bank[subject];
    const order = subject === 'network' ? [...shuffled(items.filter(q=>q.must)),...shuffled(items.filter(q=>!q.must))] : shuffled(items);
    session = {subject,order:order.map(q=>q.id),choiceOrders:{},answers:{},submitted:false,createdAt:Date.now()};
    for (const q of order) session.choiceOrders[q.id] = shuffled([0,1,2,3]);
    saveSession(); openQuiz();
    showToast('🎲 已重新洗牌！祝你答題順利');
  }
  function openQuiz() {
    if (!session) return;
    $('quizTitle').textContent = subjectNames[session.subject]+' · 75 題挑戰';
    $('quizSubtitle').textContent = session.submitted ? '完成挑戰！點選左側／手機導覽題號，複習答錯的題目。' : session.subject === 'network' ? '前 25 題是原始題庫 ※必考，後 50 題是新編模擬題。' : '75 題涵蓋計算機組織、CPU、二進位與 RISC-V。';
    $('questionIntro').hidden = session.submitted;
    $('submitArea').hidden = session.submitted;
    $('afterActions').hidden = !session.submitted;
    $('scoreBoard').hidden = !session.submitted;
    renderQuestions(); renderNavigators(); updateProgress();
    if (session.submitted) renderScore();
    view('quizView');
  }
  function lookup(id) { return allBank[session.subject][id]; }
  function questionStatus(q) {
    if (!session.submitted) return Object.hasOwn(session.answers,q.id) ? 'answered' : 'unanswered';
    return session.answers[q.id] === q.answer ? 'correct' : 'wrong';
  }
  function letterOf(q, originalIdx) {
    return 'ABCD'[session.choiceOrders[q.id].indexOf(originalIdx)];
  }
  function renderQuestions() {
    const lines = [];
    session.order.forEach((id,index) => {
      const q = lookup(id), status = questionStatus(q), hasChoice = Object.hasOwn(session.answers,id);
      const badge = q.must ? '<span class="must-badge">※必考</span>' : '';
      const source = q.must ? `原題 ${q.originalNo}` : (session.subject==='network' ? q.chapter : 'RISC-V');
      const instructionBlock = q.code ? `<div class="instruction-label">⌘ 題目指令區塊</div><pre class="instruction-block"><code>${textSafe(q.code)}</code></pre>` : "";
      const options = session.choiceOrders[id].map((originalIdx,choiceIdx) => {
        const selected = session.answers[id] === originalIdx;
        const correct = session.submitted && originalIdx === q.answer;
        const incorrect = session.submitted && selected && !correct;
        const classes = ['option-label',selected?'selected':'',session.submitted?'locked':'',correct?'is-answer':'',incorrect?'is-incorrect-choice':''].filter(Boolean).join(' ');
        const choiceText = textSafe(q.options[originalIdx]);
        const choiceIsCode = q.options[originalIdx].includes('\n');
        const checked = selected ? ' checked' : '';
        const disabled = session.submitted ? ' disabled' : '';
        return `<label class="${classes}"><input type="radio" name="question-${id}" data-question="${id}" value="${originalIdx}"${checked}${disabled}><span class="option-letter">${'ABCD'[choiceIdx]}</span><span class="option-copy ${choiceIsCode?'code-choice':''}">${choiceText}</span></label>`;
      }).join('');
      let review='';
      if (session.submitted) {
        const aLetter=letterOf(q,q.answer), aText=textSafe(q.options[q.answer]);
        if (status==='correct') {
          review=`<div class="answer-review"><div class="review-title">✓ 答對了！正確答案：${aLetter}．${aText}</div></div>`;
        } else {
          const yourChoice = hasChoice ? `${letterOf(q,session.answers[id])}．${textSafe(q.options[session.answers[id]])}` : '未作答';
          review=`<div class="answer-review"><div class="review-title">✕ ${hasChoice?'這題再複習一下':'本題未作答'}</div><p>你的答案：${yourChoice}</p><p><strong>正確答案：${aLetter}．${aText}</strong></p><p class="explanation"><strong>${session.subject==='computer'?'老師原版解析：':'解題說明：'}</strong>${textSafe(q.explanation)}</p>${q.disputed?'<div class="disputed-note">⚠ 原始題庫答案存在疑義；本網站沿用原卷標示計分，請依解析理解正確觀念。</div>':''}</div>`;
        }
      }
      lines.push(`<article id="q-${index+1}" class="question-card ${hasChoice?'is-answered ':''}${session.submitted?(status==='correct'?'is-correct':'is-wrong'):''}" tabindex="-1" aria-labelledby="heading-${index+1}"><div class="question-head"><span class="question-num">QUESTION ${String(index+1).padStart(2,'0')} / 75</span>${badge}<span class="chapter-badge">${textSafe(source)}</span></div><h3 id="heading-${index+1}">${textSafe(q.question)}</h3>${instructionBlock}<div class="options-list">${options}</div>${review}</article>`);
    });
    $('questionList').innerHTML=lines.join('');
  }
  function gridMarkup() {
    return session.order.map((id,index)=> {
      const status=questionStatus(lookup(id));
      const meaning={answered:'已作答',unanswered:'未作答',correct:'答對',wrong:'答錯或未作答'}[status];
      return `<button type="button" class="number-cell ${status==='unanswered'?'':status}" data-to="${index+1}" title="第 ${index+1} 題：${meaning}" aria-label="第 ${index+1} 題，${meaning}">${index+1}</button>`;
    }).join('');
  }
  function renderNavigators() {
    $('numberGrid').innerHTML=gridMarkup();
    $('mobileNumberGrid').innerHTML=gridMarkup();
    const legend=session.submitted ? '<span><i class="legend-dot correct"></i>答對</span><span><i class="legend-dot wrong"></i>答錯／未答</span>' : '<span><i class="legend-dot answered"></i>已作答</span><span><i class="legend-dot unanswered"></i>未作答</span>';
    $('navigatorLegend').innerHTML=legend;$('mobileLegend').innerHTML=legend;
    $('navigatorHint').textContent=session.submitted?'🟢 正確　🔴 錯誤／未作答；點題號看詳解。':'點擊題號，快速跳到題目。';
    $('mobileNavHint').textContent=session.submitted?'綠色答對、紅色答錯；點題號查看結果與詳解。':'點擊題號就能跳到該題。';
    $('navigatorTitle').textContent=session.submitted?'批改結果導覽':'答題導航';
    $('jumpUnanswered').textContent=session.submitted?'↘ 查看下一題錯題':'↓ 找下一題未答';
  }
  function countCorrect() {return session.order.reduce((n,id)=>n+(session.answers[id]===lookup(id).answer?1:0),0);}
  function updateProgress() {
    const filled=Object.keys(session.answers).length;
    const shown=session.submitted?countCorrect():filled;
    $('progressNumber').innerHTML=`${shown}<small> / ${TOTAL}</small>`;
    $('progressStatus').textContent=session.submitted?'答對題數':'已作答';
    $('progressBar').style.width=`${shown/TOTAL*100}%`;
    $('mobileNavSummary').textContent=`${shown} / ${TOTAL}`;
    $('submitHint').textContent=filled===75?'75 題全數完成！現在可以安心提交答案。':`還有 ${TOTAL-filled} 題尚未作答。未作答會計為錯誤。`;
  }
  function renderScore() {
    const correct=countCorrect(), wrong=TOTAL-correct, missing=TOTAL-Object.keys(session.answers).length;
    const rate=Math.round(correct/TOTAL*100);
    const subtitle=rate===100?'太厲害啦！你完成完美挑戰！':rate>=80?'表現很棒！再把錯題複習一下就更穩了。':rate>=60?'努力有成果！從紅色題號開始補強觀念吧。':'每次練習都會更熟悉，看看錯題解析再挑戰！';
    $('scoreBoard').hidden=false;
    $('scoreBoard').innerHTML=`<div class="score-top"><div><div class="score-kicker">✦ MISSION COMPLETED</div><h3>這次答對 ${correct} 題！</h3><p>${subtitle}</p></div><div class="score-big">${rate}<small>分</small></div></div><div class="score-metrics"><span>✓ 答對 ${correct} 題</span><span class="wrong-metric">✕ 答錯 ${wrong} 題</span><span>未作答 ${missing} 題</span><span>答對率 ${rate}%</span></div>`;
  }
  function writeRecord() {
    const records=readJson(recordKey,{});
    const old=records[session.subject]||{best:0,attempts:0};
    records[session.subject]={best:Math.max(old.best,countCorrect()),attempts:(old.attempts||0)+1,latest:countCorrect()};
    writePlain(recordKey,JSON.stringify(records));
  }
  function submitQuiz(e) {
    e.preventDefault();
    if (!session || session.submitted) return;
    session.submitted=true;session.submittedAt=Date.now();
    saveSession();writeRecord();
    $('submitArea').hidden=true;$('afterActions').hidden=false;$('questionIntro').hidden=true;
    $('quizSubtitle').textContent='已批改完成！點選紅色題號，查看錯題詳解。';
    renderQuestions();renderNavigators();updateProgress();renderScore();
    $('scoreBoard').scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
    showToast('🎉 已批改完成！點紅色題號就能複習');
  }
  function jumpTo(index) {
    if (!session) return;
    const target=$('q-'+index);if(!target)return;
    closeMobileNav();target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
    document.querySelectorAll('.number-cell').forEach(el=>el.classList.toggle('active-number',Number(el.dataset.to)===index));
    target.focus({preventScroll:true});
  }
  function goToNext(desired) {
    const found=session.order.findIndex(id=>questionStatus(lookup(id))===desired);
    if(found<0){showToast(desired==='wrong'?'太棒了！這次沒有錯題。':'75 題已經全部作答囉！');return;}
    jumpTo(found+1);
  }
  function openMobileNav() {
    if(activeView!=='quizView')return;
    $('mobileNavigator').hidden=false;$('mobileNavTrigger').setAttribute('aria-expanded','true');document.body.style.overflow='hidden';
    $('mobileNavClose').focus();
  }
  function closeMobileNav() {
    $('mobileNavigator').hidden=true;$('mobileNavTrigger').setAttribute('aria-expanded','false');document.body.style.overflow='';
  }
  function setMusicUi() {
    const playing=!$music.paused;
    $('musicToggle').classList.toggle('playing',playing);
    $('musicToggle').setAttribute('aria-pressed',String(playing));
    $('musicLabel').textContent=playing?'音樂播放中':'播放音樂';
  }
  function startMusic() {
    if(!musicWanted || !$music.paused)return;
    const attempt=$music.play();
    if(attempt && typeof attempt.catch==='function')attempt.catch(()=>{setMusicUi();});
    setMusicUi();
  }
  function toggleMusic() {
    if($music.paused){musicWanted=true;writePlain(musicKey,'on');startMusic();}
    else{$music.pause();musicWanted=false;writePlain(musicKey,'off');setMusicUi();}
  }
  const storedVolume=Number(readPlain(volumeKey));
  const chosenVolume=(readPlain(volumeKey)!==null && Number.isFinite(storedVolume)) ? Math.min(.7,Math.max(0,storedVolume)) : .30;
  $music.volume=chosenVolume;$('volumeControl').value=String(Math.round(chosenVolume*100));
  $('volumeControl').addEventListener('input',(e)=>{const v=Number(e.target.value)/100;$music.volume=v;writePlain(volumeKey,String(v));if(v>0 && $music.paused){musicWanted=true;writePlain(musicKey,'on');startMusic();}});
  $music.addEventListener('play',setMusicUi);$music.addEventListener('pause',setMusicUi);
  $('musicToggle').addEventListener('click',toggleMusic);
  $('brandHome').addEventListener('click',()=>view('homeView'));
  $('startExplore').addEventListener('click',()=>{startMusic();view('subjectsView');});
  $('subjectsBack').addEventListener('click',()=>view('homeView'));
  $('continueBtn').addEventListener('click',()=>{const saved=readJson(storageKey,null);if(validStoredSession(saved)){session=saved;startMusic();openQuiz();}else showToast('找不到可以繼續的練習紀錄');});
  document.querySelectorAll('[data-start]').forEach(btn=>btn.addEventListener('click',()=>{startMusic();startFresh(btn.dataset.start);}));
  $('backSubjects').addEventListener('click',()=>view('subjectsView'));
  $('backSubjectsBottom').addEventListener('click',()=>view('subjectsView'));
  ['restartTop','restartBottom'].forEach(id=>$(id).addEventListener('click',()=>startFresh(session.subject)));
  $('quizForm').addEventListener('submit',submitQuiz);
  $('questionList').addEventListener('change',(event)=>{
    const input=event.target.closest('input[data-question]');
    if(!input || !session || session.submitted)return;
    session.answers[input.dataset.question]=Number(input.value);saveSession();
    const card=input.closest('.question-card');card.classList.add('is-answered');
    card.querySelectorAll('.option-label').forEach(label=>label.classList.toggle('selected',label.contains(input)));
    renderNavigators();updateProgress();
  });
  const navHandler=(e)=>{const btn=e.target.closest('button[data-to]');if(btn)jumpTo(Number(btn.dataset.to));};
  $('numberGrid').addEventListener('click',navHandler);$('mobileNumberGrid').addEventListener('click',navHandler);
  $('jumpUnanswered').addEventListener('click',()=>goToNext(session.submitted?'wrong':'unanswered'));
  $('reviewWrong').addEventListener('click',()=>goToNext('wrong'));
  $('mobileNavTrigger').addEventListener('click',openMobileNav);
  $('mobileNavClose').addEventListener('click',closeMobileNav);
  $('mobileNavOverlay').addEventListener('click',closeMobileNav);
  document.addEventListener('keydown',(event)=>{if(event.key==='Escape')closeMobileNav();});
  const cheers=['你今天的努力，正在變成明天的實力！','✨ 收到一顆勇氣星星！','再一題，就多一點掌握！','錯題也是進步的藏寶圖 🗺️','今天的任務：比昨天更熟悉一點！'];
  let tapped=0;
  $('planetButton').addEventListener('click',()=>{ $('planetNote').textContent=cheers[tapped++%cheers.length];$('planetButton').animate([{transform:'scale(1)'},{transform:'scale(1.09) rotate(6deg)'},{transform:'scale(1)'}],{duration:420});startMusic();});
  updateContinue();setMusicUi();
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load',()=>{
      navigator.serviceWorker.register('./sw.js').catch(()=>{/* 靜態頁仍可正常使用 */});
    });
  }
})();
