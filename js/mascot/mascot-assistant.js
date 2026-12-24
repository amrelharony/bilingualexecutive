// Amr's responsive chat and notification UI. Character artwork and poses live in companion-sprites.js.
(function () {
  'use strict';

  const chat = window._BookChat;
  const dialogue = window.AmrDialogue;
  const appShell = document.querySelector('.app-shell');
  if (!appShell || !chat || window.bookMascot) return;
  const settings = document.querySelector('.app-options-toggle');
  const pageFigure = document.querySelector('.amr-page-figure');
  const badges = document.querySelectorAll('[data-amr-unread]');
  const unreadStatus = document.getElementById('amr-unread-status');

  function visible(element) {
    if (!element || element.closest('[hidden],[inert]') || !element.getClientRects().length) return false;
    const box = element.getBoundingClientRect();
    return box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
  }

  function companionTrigger() {
    return [pageFigure, settings].find(visible);
  }

  const panel = document.createElement('dialog');
  panel.id = 'amr-chat';
  panel.className = 'mascot-panel';
  panel.setAttribute('aria-labelledby', 'amr-chat-title');
  panel.innerHTML = `
    <div class="mascot-panel-inner">
      <header class="amr-chat-bar">
        <div class="amr-chat-mark">
          <button type="button" class="amr-chat-avatar" aria-label="Wave to Amr" title="Wave to Amr"><span aria-hidden="true">A</span></button>
        </div>
        <button type="button" class="amr-chat-back" aria-label="Back to conversation" hidden><i class="fa-solid fa-arrow-left" aria-hidden="true"></i></button>
        <div class="amr-chat-heading"><h2 id="amr-chat-title">Ask Amr</h2><p class="amr-chat-subtitle">The Bilingual Executive</p></div>
        <button type="button" class="amr-chat-find" aria-label="Find a tool" title="Find a tool" hidden><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></button>
        <button type="button" class="amr-chat-scenes" aria-label="Amr’s scenes" title="Scenes" aria-controls="amr-chat-gallery" aria-expanded="false"><i class="fa-solid fa-clapperboard" aria-hidden="true"></i></button>
        <button type="button" class="amr-chat-more" aria-label="More options" aria-haspopup="dialog"><i class="fa-solid fa-ellipsis" aria-hidden="true"></i></button>
        <button type="button" class="amr-chat-enlarge" aria-label="Enlarge chat" title="Enlarge chat" aria-pressed="false"><i class="fa-solid fa-up-right-and-down-left-from-center" aria-hidden="true"></i></button>
        <button type="button" class="mascot-close-btn" aria-label="Close chat" title="Close chat" autofocus><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
      </header>
      <button type="button" class="amr-jump">Go to question</button>
      <div class="mascot-chat">
        <div class="amr-chat-welcome">
          <div>
            <div class="amr-welcome-actions"><small>Explore the book</small><button type="button" class="amr-welcome-listen" aria-pressed="false" hidden>Listen</button></div>
            <h3>What are you working on?</h3><p></p>
            <div class="amr-book-tasks"><button type="button" data-book-find>Find a tool</button><button type="button" data-book-read>Read summary</button></div>
            <button type="button" class="amr-context-guide" aria-haspopup="dialog" hidden>How to use this tool <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
          </div>
        </div>
        <div class="amr-chat-thread" role="log" aria-label="Conversation with Amr" aria-live="polite" aria-relevant="additions"></div>
        <aside class="amr-chat-result" aria-label="Tool result" hidden><strong>Your latest result</strong><p></p><small hidden></small></aside>
        <section class="amr-focus-review" aria-label="Current step" hidden></section>
        <div class="mascot-prompts"></div>
        <div class="amr-chat-shortcuts">
          <button type="button" data-shortcut="guide"><i aria-hidden="true" class="fa-solid fa-route"></i>Guide me</button>
          <button type="button" data-shortcut="bank"><i aria-hidden="true" class="fa-solid fa-landmark"></i>Run the bank</button>
          <button type="button" data-shortcut="coach"><i aria-hidden="true" class="fa-solid fa-compass"></i>Coach me</button>
          <button type="button" data-shortcut="whatif"><i aria-hidden="true" class="fa-solid fa-code-branch"></i>What if</button>
          <button type="button" class="amr-chat-office" aria-label="Visit office with Amr" aria-haspopup="dialog" title="Visit Amr’s office" hidden><i class="fa-solid fa-door-open" aria-hidden="true"></i><span>Visit office</span></button>
          <button type="button" data-shortcut="decisions" hidden>Review decisions</button>
          <button type="button" data-shortcut="remote" hidden>Phone remote</button>
        </div>
      </div>
      <section id="amr-chat-modes" aria-label="Conversation modes" hidden></section>
      <section class="amr-tool-finder" aria-label="Search the book toolkit" hidden>
        <label for="amr-chat-search" class="amr-finder-heading">What do you need to do?</label>
        <div class="amr-tool-query"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><input type="search" id="amr-chat-search" autocomplete="off" enterkeyhint="search" placeholder="Try “data quality” or “cost”" aria-label="Search by tool or task" aria-controls="amr-tool-matches"></div>
        <p class="amr-tool-count"></p>
        <div class="amr-tool-matches" id="amr-tool-matches"></div>
      </section>
      <section id="amr-chat-gallery" aria-label="Amr’s scenes" hidden>
        <div class="amr-scene-search">
          <label class="amr-tool-query"><i aria-hidden="true" class="fa-solid fa-magnifying-glass"></i><input type="search" autocomplete="off" enterkeyhint="search" placeholder="Find a scene" aria-label="Find a scene" aria-controls="amr-scene-list"></label>
          <p class="amr-scene-count"></p>
        </div>
        <div id="amr-scene-list"></div>
      </section>
      <span class="sr-only amr-search-status" role="status" aria-atomic="true"></span>
      <form class="mascot-input-wrap">
        <button type="button" class="amr-short-menu" aria-label="Privacy and chat options" aria-expanded="false"><i class="fa-solid fa-lock" aria-hidden="true"></i></button>
        <div class="amr-data-bar">
          <button class="amr-route" type="button" aria-haspopup="dialog"><i aria-hidden="true" class="fa-solid fa-lock"></i><span>Chat privacy</span></button>
          <button type="button" class="amr-reconnect" hidden>Reconnect</button>
          <button type="button" class="amr-stop-reply" hidden>Stop reply</button>
        </div>
        <div class="amr-chat-controls">
          <button type="button" class="amr-choose-mode" aria-expanded="false" aria-controls="amr-chat-modes">
            <i class="fa-solid fa-grip" aria-hidden="true"></i><span>Ask</span><i class="fa-solid fa-chevron-up" aria-hidden="true"></i>
          </button>
          <label class="amr-chat-audience">
            <select aria-label="Answer perspective">
              <option value="both">Both perspectives</option>
              <option value="business">Business</option>
              <option value="technology">Technology</option>
            </select>
            <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
          </label>
          <span class="amr-chat-local" hidden>Local rehearsal</span>
        </div>
        <section class="amr-talk" aria-label="Voice conversation" hidden>
          <div class="amr-talk-intro">
            <p id="amr-audio-notice">Your browser may process microphone audio online, even for an on-device answer. Chat privacy controls what happens to the text.</p>
            <label>Microphone language
              <select class="amr-spoken-language">
                <option value="en-US">English</option>
                <option value="ar-EG" lang="ar">العربية (مصر)</option>
              </select>
            </label>
            <p class="amr-ar-hint" hidden dir="rtl" lang="ar">جرّب «آخر نتيجة»، «إيه اللي اتغير؟» أو «ارشدني». الأوامر الأساسية محلية. بعض تفاصيل الأدوات بالإنجليزية.</p>
            <label><input type="checkbox"> Hands-free · send final speech automatically and listen again after each reply</label>
          </div>
          <div class="amr-talk-row">
            <button type="button" class="amr-talk-start" aria-describedby="amr-audio-notice">Start voice</button>
            <button type="button" class="amr-talk-stop">Cancel</button>
          </div>
        </section>
        <p class="amr-voice-status" role="status"></p>
        <div class="amr-chat-field">
          <textarea class="mascot-input" rows="1" placeholder="Ask Amr a question…" aria-label="Question for Amr" maxlength="500" dir="auto" enterkeyhint="send"></textarea>
          <button type="button" class="mascot-voice-btn" hidden aria-label="Dictate a question" title="Dictate a question" aria-pressed="false"><i class="fa-solid fa-microphone" aria-hidden="true"></i></button>
          <button type="submit" class="mascot-send" aria-label="Send question" title="Send question" disabled><i class="fa-solid fa-arrow-up" aria-hidden="true"></i></button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(panel);
  const log = panel.querySelector('.mascot-chat');
  const thread = panel.querySelector('.amr-chat-thread');
  const welcome = panel.querySelector('.amr-chat-welcome');
  const toolGuide = welcome.querySelector('.amr-context-guide');
  toolGuide.addEventListener('click', () => chooseMode('guide'));
  const enlarge = panel.querySelector('.amr-chat-enlarge');
  const scenes = panel.querySelector('.amr-chat-scenes');
  const gallery = panel.querySelector('#amr-chat-gallery');
  const sceneQuery = gallery.querySelector('input');
  const sceneList = gallery.querySelector('#amr-scene-list');
  const resultCard = panel.querySelector('.amr-chat-result');
  const heading = panel.querySelector('#amr-chat-title');
  const subtitle = panel.querySelector('.amr-chat-subtitle');
  const prompts = panel.querySelector('.mascot-prompts');
  const shortcuts = panel.querySelector('.amr-chat-shortcuts');
  const office = panel.querySelector('.amr-chat-office');
  const modeButton = panel.querySelector('.amr-choose-mode');
  const modeList = panel.querySelector('#amr-chat-modes');
  const perspective = panel.querySelector('.amr-chat-audience select');
  const localLabel = panel.querySelector('.amr-chat-local');
  const voiceStatus = panel.querySelector('.amr-voice-status');
  const finder = panel.querySelector('.amr-tool-finder');
  const finderQuery = finder.querySelector('input');
  const find = panel.querySelector('.amr-chat-find');
  const back = panel.querySelector('.amr-chat-back');
  const input = panel.querySelector('.mascot-input');
  const send = panel.querySelector('.mascot-send');
  const close = panel.querySelector('.mascot-close-btn');
  const form = panel.querySelector('form');
  const compactOptions = form.querySelector('.amr-short-menu');
  const routeLabel = form.querySelector('.amr-route');
  const reconnect = form.querySelector('.amr-reconnect');
  const stopReply = form.querySelector('.amr-stop-reply');
  const privacy = document.createElement('dialog');
  privacy.id = 'amr-chat-privacy';
  privacy.setAttribute('aria-labelledby','amr-privacy-title');
  privacy.innerHTML = `
    <header><h2 id="amr-privacy-title">Chat privacy</h2><button type="button" aria-label="Close privacy settings" autofocus>×</button></header>
    <div class="amr-data-options">
      <p>Result shortcuts and coaching run on this device. Other questions go online with the current tool or chapter title and your chosen perspective. Each tool question is sent separately.</p>
      <section class="amr-data-result" hidden>
        <label><input type="checkbox" class="amr-attach"> Include this result once</label>
        <p>Only the next online question will include these details.</p>
        <div class="amr-data-preview"></div>
      </section>
      <section>
        <h3>General chat</h3><p class="amr-history-info"></p>
        <label><input type="checkbox" class="amr-remember"> Use and save general chat history</label>
        <p>Up to 10 recent messages go with each general question. This browser keeps up to 20 messages for 7 days after the last save. Tool questions stay out of this history.</p>
        <button type="button" class="amr-start-fresh">Start fresh</button>
        <button type="button" class="amr-delete-chat">Clear chat history</button>
        <p class="amr-privacy-status" role="status"></p>
      </section>
    </div>
    <button type="button" class="amr-data-done">Done</button>`;
  document.body.append(privacy);
  const attach = privacy.querySelector('.amr-attach');
  const remember = privacy.querySelector('.amr-remember');
  const status = privacy.querySelector('.amr-privacy-status');
  const eraseChat = privacy.querySelector('.amr-delete-chat');
  let activeRequest, retryTimer, temporaryHistory=[], askDraft='';
  // Recovery changes availability, never the privacy route of a draft
  // started while offline. Only Reconnect or a new draft releases it.
  let offlineDraft = false;
  function updatePrivacy() {
    const data = dialogue.preview(context.outcome);
    privacy.querySelector('.amr-data-result').hidden = mode!=='ask'||!data.length;
    privacy.querySelector('.amr-data-preview').textContent = data.join('\n');
    const count = chat.chatHistory.length;
    privacy.querySelector('.amr-history-info').textContent = count ? count+' saved messages on this device.' : 'No saved messages on this device.';
    eraseChat.disabled = !count;
    delete eraseChat.dataset.confirm;
    eraseChat.textContent='Clear chat history';
  }
  routeLabel.onclick = () => {
    stopVoice();
    updatePrivacy();
    status.textContent='';
    privacy.showModal();
    privacy.querySelector('.amr-data-options').scrollTop=0;
  };
  privacy.querySelector('header button').onclick=privacy.querySelector('.amr-data-done').onclick=()=>privacy.close();
  privacy.oncancel=()=>{attach.checked=false;};
  privacy.onclose=()=>{ if(panel.open) {updateSend();composerControl(routeLabel).focus({preventScroll:true});} };
  function freshChat() {
    cancelReply();
    stopVoice();
    clearVoiceCheck();
    endExchange();
    temporaryHistory=[];
    askDraft='';
    context.history=[];
    remember.checked=attach.checked=false;
    thread.replaceChildren();
    if (context.outcome) thread.append(resultCard);
    resetMode(true);
    initialPrompts();
    updatePrivacy();
    updateSend();
  }
  privacy.querySelector('.amr-start-fresh').onclick=()=>{
    freshChat();
    status.textContent='Started a private conversation. Previous saved messages stay separate.';
  };
  eraseChat.onclick=()=>{
    if(!eraseChat.dataset.confirm) {
      eraseChat.dataset.confirm='true';
      eraseChat.textContent='Confirm clearing all chat messages';
      return;
    }
    chat.clearHistory();
  };
  window.addEventListener('amr-chat-cleared',()=>{
    freshChat();
    status.textContent='Chat history cleared on this device.';
  });
  window.addEventListener('amr-chat-expired',()=>{
    const old=thread.querySelectorAll('[data-amr-saved]');
    if (old.length) stopVoice();
    old.forEach(message=>message.remove());
    if (privacy.open) {
      updatePrivacy();
      status.textContent='The previous conversation expired after seven days.';
    }
    updateSend();
  });
  window.addEventListener('amr-chat-updated',()=>{
    remember.checked=false;
    temporaryHistory=[];
    if (privacy.open) {
      updatePrivacy();
      status.textContent='History changed in another tab. Choose whether to use those messages.';
    }
    updateSend();
  });
  remember.onchange=()=>{ temporaryHistory=[];updateSend(); };
  attach.onchange=updateSend;
  reconnect.onclick=()=>{
    chat.reconnect();
    offlineDraft=false;
    voiceStatus.textContent='Your next question can go online. No message was resent.';
    updateSend();
  };
  stopReply.onclick=()=>{cancelReply();input.focus({preventScroll:true});};
  function cancelReply() {
    if (!activeRequest) return;
    const {controller,reply}=activeRequest;
    activeRequest.portrait.cancel();
    activeRequest=null;
    controller.abort();
    streaming=false;
    lastSubmit=0;
    reply.removeAttribute('aria-busy');
    reply.textContent='Reply stopped.';
    restPortrait();
    stopVoice();
    updateSend();
    initialPrompts();
  }
  function routeHint(draft) {
    if (mode==='ask') {
      if (!draft) offlineDraft=false;
      else if (!chat.canTryOnline || navigator.onLine===false) offlineDraft=true;
    }
    const local=mode!=='ask'||sceneCommand(draft)||resultIntent(draft)||(draft!==askDraft && dialogue.guideCommand(draft))||dialogue.arabicHelp(draft);
    const ar=dialogue.arabic(draft);
    const attached=attach.checked && dialogue.preview(context.outcome).length;
    const history=!context.tool && remember.checked;
    const offline=offlineDraft||!chat.canTryOnline||navigator.onLine===false;
    const route=local||offline ? (ar?'على هذا الجهاز':'On this device') :
      attached ? (ar?'متصل · مع النتيجة':'Online · Result included') :
      history ? 'Online · Saved history on' :
      context.tool ? (ar?'متصل · دون النتيجة':context.outcome?'Online · Result excluded':'Online · Chat privacy') :
      chat.chatHistory.length ? 'Online · Saved history off' : 'Online · Chat privacy';
    const label=routeLabel.querySelector('span');
    if (label.textContent!==route) label.textContent=route;
    routeLabel.setAttribute('aria-label','Chat privacy · '+route);
    reconnect.hidden=mode!=='ask'||!offline||streaming;
    reconnect.disabled=navigator.onLine===false;
    reconnect.textContent=ar?'إعادة الاتصال':'Reconnect';
    stopReply.hidden=!streaming;
  }
  const portrait = panel.querySelector('.amr-chat-avatar');
  const sprite = document.createElement('span');
  sprite.className = 'amr-sprite';
  sprite.setAttribute('aria-hidden', 'true');
  // Listen can replace the resting pose before its image finishes loading.
  // Speech needs a connected sprite regardless of which pose loads first.
  portrait.append(sprite);
  // The dialog owns its own portrait. A chat gesture never changes the
  // workspace pose, even when the user closes this panel immediately.
  const reducePortrait = window.matchMedia('(prefers-reduced-motion: reduce)');
  const animatedChat = () => window.AmrLife?.mode === 'playful' && !reducePortrait.matches;
  let gestureTimer,portraitTurn=0;
  function paintPortrait(state,onReady) {
    const turn=++portraitTurn;
    clearTimeout(gestureTimer);
    gestureTimer=0;
    if (!panel.open || !state || narration) return;
    portrait.title = state.caption ? state.caption + ' · Wave to Amr' : 'Wave to Amr';
    window.AmrArt?.paint(sprite, state.pose, () => {
      if (turn!==portraitTurn || !panel.open) return;
      onReady?.();
      if (panel.open && state.discover) window.AmrOffice?.discover?.(state.pose);
    }, state.activity);
  }
  function restPortrait() { paintPortrait({pose:'at-rest'}); }
  function responsivePortrait() {
    return available(true) && !reducePortrait.matches && !narration && !recognition && !session &&
      ['balanced','playful'].includes(window.AmrLife?.mode);
  }
  // Start the hold once the first frame is on screen. A cold atlas can take
  // longer to arrive than a dance beat. A newer request cancels both timers.
  function timedPortrait(pose, then, duration) {
    const replay = sprite.dataset.pose === pose;
    let started=false;
    const begin=()=>{
      if (started) return;
      started=true;
      clearTimeout(gestureTimer);
      gestureTimer=setTimeout(then || restPortrait,duration || window.AmrArt?.preview?.(pose)?.duration || 1200);
    };
    paintPortrait({pose},begin);
    if (replay) window.AmrArt?.replay?.(sprite);
    if (sprite.dataset.pose===pose) begin();
    else gestureTimer=setTimeout(restPortrait,9500);
  }
  function gesture(pose, then, duration) {
    if (!pose || streaming || !responsivePortrait()) return;
    timedPortrait(pose,then,duration);
  }
  portrait.addEventListener('click', event => {
    if (narration) return stopVoice();
    if (streaming || !responsivePortrait()) return;
    if (!event.detail) return gesture(window.AmrInteractions?.continuation?.(sprite.dataset.pose) || 'wave');
    const rect = portrait.getBoundingClientRect();
    const pose = window.AmrInteractions?.tap({
      pose:sprite.dataset.pose,
      head:event.clientY < rect.top + rect.height * .34,
      side:event.clientX < rect.left + rect.width / 2 ? 'left' : 'right'
    });
    // An empty answer deliberately lets the last tap play out.
    gesture(pose ?? 'wave');
  });

  // Only the current reply informs the expression. Never celebrate a risk
  // or a negative outcome on the strength of a few encouraging words.
  function answerGesture(question, answer, error) {
    if (error) return 'feel-concerned-1';
    const thanks = /^(?:thanks|thank you|thx|ty|cheers|shukran|شكرً?اً?|متشكر|تسلم)(?:\s+(?:so much|very much|a lot))?(?:[,،]?\s+(?:amr|يا عمرو))?[.!،,؟\s]*$/iu.test(question);
    if (thanks) return 'bashful';
    if (context.outcome || window.AmrLife?.cautious?.()) return 'feel-reflective-1';
    const words = answer.toLowerCase().match(/\p{L}+/gu) || [];
    let warm = 0;
    for (const word of words) {
      if (/^(?:bad|wrong|hate|terrible|confused|broken|error|annoying|frustrated|disappointed|awful|problem|fail(?:ed|ure)?|stuck|issue|risk|loss|avoid|خطأ|مشكلة|فشل|خطر|مخاطر|خسارة)$/.test(word)) return 'feel-reflective-1';
      if (/^(?:thanks|great|awesome|love|cool|nice|helpful|amazing|excellent|perfect|good|appreciate|wonderful|fantastic|brilliant|ممتاز|رائع|مفيد|جيد|أحسنت)$/.test(word)) warm++;
    }
    return warm >= 4 ? 'delight' : 'key-point';
  }

  // This belongs to one new Ask turn, never to restored messages. Only the
  // existing mouth renderer sees short slices of text. Audio stays opt-in.
  function replyPortrait(question, submittedContext) {
    let active = responsivePortrait() && !input.value.trim();
    let moving = false, gap, lastWrite = -Infinity, length = 0;
    const current = () => active && mode === 'ask' && context.key === submittedContext &&
      responsivePortrait() && gallery.hidden && !input.value.trim();
    if (active) paintPortrait({pose:'thinking'});
    function pause() {
      clearTimeout(gap);
      if (moving && !narration && !recognition) window.AmrCharacter?.speak?.(sprite,false);
      moving = false;
    }
    function cancel() {
      active = false;
      pause();
    }
    function write(text) {
      // The stream delivers all words so far. A duplicate or whitespace
      // heartbeat should not keep the mouth moving through a pause.
      if (!text || !current() || !window.AmrCharacter?.speak || text.length <= length) return;
      const words = text.slice(length).trim();
      length = text.length;
      if (!words) return;
      clearTimeout(gap);
      gap = setTimeout(pause, 280);
      const now = performance.now();
      if (now - lastWrite < 180) return;
      lastWrite = now;
      moving = true;
      window.AmrCharacter.speak(sprite,true,text.slice(-16),1.4);
    }
    function finish(error, answer = '') {
      if (!active) return;
      const react = current();
      cancel();
      if (!react) {
        if (!narration && !recognition) restPortrait();
        return;
      }
      const pose = answerGesture(question, answer, error);
      if (!error) window.AmrInteractions?.record?.(pose === 'bashful' ? 'thanked' : 'chatted');
      gesture(pose);
    }
    return {write, finish, cancel};
  }

  let returnFocus = null;
  let recognition = null;
  let streaming = false;
  let context = {};
  let memoryScope = 0;
  let conversation = false;
  let finderTrigger = null;
  let unread = 0;
  let lastSubmit = 0;
  let promptTimer = 0;
  let mode = 'ask';
  let rehearsal;
  const rehearsals = new Map();
  let coachRevision;
  const modeDrafts = new Map();
  let lastCoachQuestion = null;
  const modes = {
    ask: ['Ask', 'comments', 'Explore the book or a tool', 'Ask Amr…'],
    guide: ['Guide me', 'route', 'Follow a tool step by step'],
    bank: ['Run the bank', 'landmark', 'Lead Meridian Trust'],
    voice: ['Voice chat', 'microphone', 'Speak and hear replies'],
    explain: ['Explain', 'lightbulb', 'Unpack a result or idea', 'Explain…'],
    numbers: ['Show the math', 'calculator', 'Trace inputs and assumptions'],
    challenge: ['Challenge me', 'scale-balanced', 'Test an assumption', 'My idea is…'],
    coach: ['Coach me', 'compass', 'Choose a next step', 'My goal is…'],
    teach: ['Teach Amr', 'chalkboard-user', 'Explain it in your own words'],
    decisions: ['Decisions', 'book-open', 'Review your decision journal'],
    remote: ['Phone remote', 'mobile-screen', 'Pair a presentation screen'],
    draft: ['Move a draft', 'arrow-right-arrow-left', 'Continue on a second device'],
    continuity: ['Transfer saved work', 'box-archive', 'Copy a bank, goals or journal'],
    scan: ['Scan notes', 'camera', 'Bring a handwritten note'],
    profile: ['Practice profile', 'chart-column', 'See skills and learning style'],
    boardroom: ['Boardroom', 'briefcase', 'Rehearse a proposal', 'Make your case…'],
    whatif: ['What if', 'code-branch', 'Try a different input', 'What would you change?'],
    progress: ['My progress', 'chart-line', 'Review saved results', 'My progress…'],
    translate: ['Translate', 'language', 'Bridge business and tech', 'Enter a term…']
  };
  const changeQuestion = 'What changed?';
  const nextQuestion = 'What should I try next?';
  const savedQuestion = 'Show saved result';
  const savedDate = new Intl.DateTimeFormat(undefined, {year:'numeric', month:'short', day:'numeric', hour:'numeric', minute:'2-digit'});

  function playCue(frequency) {
    const audio = window._spatialAudio;
    if (!window.AmrBehavior?.silent() && animatedChat() && audio?.isEnabled()) window._sono?.chime(frequency, 0.12, 0.045, audio.panFromElement(portrait));
  }

  // He stands beside the open chat, or on its upper edge on a phone held
  // upright, turned to it. amr-agile-panel.css decides which one fits.
  const mark = panel.querySelector('.amr-chat-mark');
  const roomy = window.matchMedia('(min-width:700px) and (min-height:600px)');
  function standBeside() {
    const side = getComputedStyle(mark).getPropertyValue('--amr-beside').trim() || 'right';
    if (mark.dataset.amrBeside === side) return;
    mark.dataset.amrBeside = side;
    if (sprite.dataset.pose === 'at-rest') restPortrait();
  }
  function updateViewport() {
    const viewport = window.visualViewport;
    if (!viewport || !panel.open) return;
    panel.style.setProperty('--amr-viewport-height', viewport.height + 'px');
    panel.style.setProperty('--amr-viewport-bottom', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px');
    panel.classList.toggle('amr-compact', viewport.height < 410);
    // The keyboard of a phone takes the room he stands in. He waits until it closes.
    panel.classList.toggle('amr-alone', !roomy.matches &&
      (viewport.height < window.innerHeight - 80 || viewport.height < (window.innerWidth < 560 ? 480 : 290)));
    standBeside();
    const wasCompact = panel.classList.contains('amr-low-height');
    const low = viewport.height < 290;
    const active = document.activeElement;
    panel.classList.toggle('amr-low-height', low);
    if (wasCompact !== low) {
      // Rotation or the soft keyboard can replace the row that held focus.
      collapseOptions();
      if (!form.hidden && (active === compactOptions || active?.closest('.amr-chat-controls,.amr-data-bar'))) {
        composerControl(active === compactOptions ? routeLabel : active).focus({preventScroll:true});
      }
    }
    if (document.activeElement === input && input.selectionEnd === input.value.length) {
      requestAnimationFrame(() => {
        if (document.activeElement === input && input.selectionEnd === input.value.length) input.scrollTop = input.scrollHeight;
      });
    }
  }

  function updateShortcuts() {
    shortcuts.querySelector('[data-shortcut="decisions"]').hidden=!window.AmrGuide?.reviewDue?.();
    const remote=shortcuts.querySelector('[data-shortcut="remote"],[data-shortcut="draft"],[data-shortcut="continuity"]');
    const bridge=window.AmrBridge;
    remote.hidden=!(bridge?.connected || bridge?.pending || bridge?.toolOpen);
    remote.textContent=bridge?.transferPending?'Review transfer':bridge?.pending?'Review draft':bridge?.toolOpen?'Switch devices':'Phone remote';
    remote.dataset.shortcut=bridge?.transferPending?'continuity':bridge?.pending||bridge?.toolOpen?'draft':'remote';
  }
  window.addEventListener('amr-bridge-change',()=>{if(panel.open) updateShortcuts();});
  window.addEventListener('amr-guide-change',()=>{if(panel.open) updateShortcuts();});
  let lastPanelPoint = -Infinity;
  // Only open the review after the reader has asked for chat. Data shown
  // here is local and separate from the conversation and cloud attachments.
  const focusCard=panel.querySelector('.amr-focus-review');
  const persona=()=>window.AmrBehavior?.personality() || 'mentor';
  function reviewContext() {
    const {tool,outcome}=context;
    focusCard.hidden=true;
    focusCard.replaceChildren();
    if (mode!=='ask' || !tool || !window.AmrTutor || outcome?.historical || outcome?.preview) return;
    const recent=window.AmrBehavior?.context(tool.id);
    const driver=outcome && window.AmrTutor.driver();
    const insight=!outcome && recent && window.AmrTutor.context(recent.field);
    if (!driver && !insight || insight && insight.tool!==tool.id) return;
    const kind=driver?'result':'field';
    const liked=window.AmrProgress?.helpful(tool.id,kind);
    const title=document.createElement('summary');
    const copy=document.createElement('p');
    const row=document.createElement('div');
    const primary=document.createElement('button');
    primary.type='button';
    primary.className='amr-review-primary';
    primary.setAttribute('aria-haspopup','dialog');
    primary.textContent=driver?'Show the calculation':'Walk me through';
    if (driver) {
      title.textContent=driver.title;
      copy.textContent=driver.detail;
      if (!window.AmrScenarioModels?.tools?.includes(tool.id)) primary.textContent='Walk me through';
      primary.onclick=()=>chooseMode('numbers');
    } else {
      title.textContent=insight.field;
      const intro={invalid:'Check the entry',revision:'Review this step',pause:'A place to start',experiment:'Compare one change'};
      title.textContent=(intro[recent.reason]?intro[recent.reason]+' · ':'')+insight.field;
      copy.textContent=insight.hint || 'Follow this field through the tool, one step at a time.';
      primary.onclick=()=>{stopVoice();window.AmrTutor.open(primary,recent.field);};
    }
    row.append(primary);
    if (recent?.reason==='experiment' && window.AmrScenarios?.open && window.AmrScenarioModels?.tools?.includes(tool.id)) {
      const trial=document.createElement('button');
      trial.type='button';
      trial.textContent='What if';
      trial.onclick=()=>chooseMode('whatif');
      row.append(trial);
    }
    const details=document.createElement('details');
    const helpful=document.createElement('div');
    helpful.className='amr-rate-hint';
    const label=document.createElement('span');
    label.setAttribute('role','status');
    helpful.append(label);
    details.open=liked!==false && persona()!=='silent';
    for (const positive of [true,false]) {
      const choice=document.createElement('button');
      choice.type='button';
      choice.textContent=positive?'Helpful':'Fewer tips like this';
      choice.setAttribute('aria-pressed',String(liked===positive));
      choice.onclick=()=>{
        const undo=choice.getAttribute('aria-pressed')==='true';
        const newValue=undo?null:positive;
        const saved=window.AmrProgress?.feedback(tool.id,kind,newValue);
        if(saved===false){label.textContent='Could not save preference.';return;}
        helpful.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(!undo&&b===choice)));
        label.textContent=undo?'Preference removed.':(positive?'Marked helpful.':'Fewer tips enabled.')+' Press again to undo.';
      };
      helpful.append(choice);
    }
    details.append(title,copy,helpful);
    focusCard.append(details,row);
    focusCard.dataset.hand=window.AmrBehavior?.hand() || '';
    focusCard.hidden=false;
  }
  window.addEventListener('amr-personality-change',()=>{
    if (window.AmrBehavior?.silent()) { stopVoice();hideNotice();clearBadge(); }
    if (panel.open) {reviewContext();if (context.outcome) initialPrompts();}
  });
  // Browser Back closes chat before it navigates away from the current task.
  // Draft text stays in this tab and is never written into the history entry.
  let chatEntry = null;
  window.addEventListener('popstate', () => {
    if (history.state?.bookLayer==='chat' && !location.hash) {
      if (!panel.open) openPanel(pageFigure);
      return;
    }
    if (history.state?.amrChat === location.hash && location.hash.startsWith('#tool/')) {
      chatEntry = location.hash;
      if (!panel.open) openPanel(pageFigure);
      return;
    }
    if (!panel.open || (!chatEntry && location.hash)) return;
    chatEntry = null;
    panel.close();
  });
  function openPanel(invoker, requestedMode) {
    // A close event is queued. Finish clearing the old voice/request state
    // before a rapid reopen starts a new exchange.
    if (!panel.open && panel.classList.contains('open')) finishClose();
    refreshCoachReplies();
    updateShortcuts();
    if (panel.open) {
      if (requestedMode && !gallery.hidden) showScenes(false,false);
      if (requestedMode==='check-voice') showVoiceCheck();
      else if (requestedMode) chooseMode(requestedMode);
      return;
    }
    returnFocus = visible(invoker) ? invoker : companionTrigger();
    const showLatest = unread > 0;
    clearBadge();
    hideNotice();
    const changedContext = refreshContext();
    reviewContext();
    // Measure the companion before the modal makes the workspace inert.
    const anchor = pageFigure?.getBoundingClientRect();
    panel.dataset.side = anchor?.width && anchor.left + anchor.width / 2 < innerWidth / 2 ? 'left' : 'right';
    panel.dataset.edge = anchor?.height && anchor.top + anchor.height / 2 < innerHeight / 2 ? 'top' : 'bottom';
    panel.showModal();
    updateViewport();
    if (history.state?.amrChat === location.hash) chatEntry = location.hash;
    else if (location.hash.startsWith('#tool/')) {
      const key = location.hash;
      try {
        history.pushState({ ...history.state, amrChat:key }, '', location.href);
        chatEntry = key;
      } catch { /* Native dialog dismissal remains available. */ }
    }
    if(!location.hash) window.BookRoutes?.opened('chat');
    panel.classList.add('open');
    readPerspective();
    office.hidden = !window.AmrOffice?.open;
    syncFinder();
    if (context.outcome) {
      beginConversation();
      if (mode === 'ask') thread.append(resultCard);
      initialPrompts();
    }
    const greeting=pageFigure?.dataset.amrGreeting;
    if (pageFigure) delete pageFigure.dataset.amrGreeting;
    if (responsivePortrait() && !requestedMode && invoker===pageFigure && greeting) gesture(greeting);
    else if (responsivePortrait() && window.AmrLife?.mode==='playful' && !requestedMode &&
        !context.outcome && !context.tool && !window.AmrLife.cautious?.() && performance.now()-lastPanelPoint>=60000) {
      // Point into the actual conversation. A pat, a result or a voice request
      // takes precedence and never queues another greeting behind it.
      const box=panel.getBoundingClientRect(), face=portrait.getBoundingClientRect();
      const side=face.left+face.width/2 < box.left+box.width/2?'right':'left';
      gesture('point-'+side+'-down');
      lastPanelPoint=performance.now();
    } else restPortrait();
    updateViewport();
    updateSend();
    if (!focusCard.hidden && !requestedMode) {
      // Keep the result and its explanation together, above the prompt list.
      const first=context.outcome && resultCard.isConnected ? resultCard : focusCard;
      if (conversation || first.getBoundingClientRect().bottom>log.getBoundingClientRect().bottom) revealReply(first,true);
      else log.scrollTop=0;
    } else if (showLatest || context.outcome || (conversation && changedContext)) updateScroll(true);
    playCue(460);
    if (requestedMode==='check-voice') showVoiceCheck();
    else if (requestedMode) chooseMode(requestedMode);
    else if (window.matchMedia('(pointer: fine)').matches && !input.disabled) input.focus({ preventScroll: true });
    else close.focus({ preventScroll: true });
  }
  enlarge.addEventListener('click', () => {
    const large = panel.classList.toggle('amr-expanded');
    const label = large ? 'Shrink chat' : 'Enlarge chat';
    enlarge.title = label;
    enlarge.setAttribute('aria-label', label);
    enlarge.setAttribute('aria-pressed', String(large));
    enlarge.firstElementChild.className = 'fa-solid ' + (large ? 'fa-down-left-and-up-right-to-center' : 'fa-up-right-and-down-left-from-center');
  });
  close.addEventListener('click', () => panel.close());
  panel.addEventListener('cancel', event => {
    if (!gallery.hidden) { event.preventDefault(); showScenes(false, true); }
    else if (panel.classList.contains('amr-finding')) { event.preventDefault(); showFinder(false, true); }
    else if (!modeList.hidden) { event.preventDefault(); showModes(false, true); }
  });
  panel.addEventListener('click', event => { if (event.target === panel) panel.close(); });
  panel.addEventListener('close', finishClose);
  panel.addEventListener('close', () => { if (!panel.open) collapseOptions(); });
  function finishClose() {
    if (panel.open || !panel.classList.contains('open')) return;
    clearSearchNote();
    cancelReply();
    if (privacy.open) privacy.close();
    attach.checked=false;
    privacy.querySelector('.amr-data-preview').textContent='';
    panel.classList.remove('open');
    window.BookRoutes?.close('chat');
    const ownedEntry = chatEntry;
    chatEntry = null;
    if (ownedEntry && history.state?.amrChat === ownedEntry && location.hash === ownedEntry) history.back();
    context.recalling = false;
    endExchange();
    stopVoice();
    window.AmrNaturalVoice?.forget();
    clearVoiceCheck();
    clearTimeout(gestureTimer);
    window.AmrArt?.cancel(sprite);
    if (!gallery.hidden) showScenes(false, false);
    if (panel.classList.contains('amr-finding')) showFinder(false, false);
    if (!modeList.hidden) showModes(false, false);
    // The page character is hidden while a dialog is open. Let its layout update before restoring focus.
    const invoker = returnFocus;
    requestAnimationFrame(() => {
      const focused = document.activeElement;
      const needsFocus = !focused || focused === document.body || focused === invoker || panel.contains(focused);
      if (needsFocus && !panel.open && !document.querySelector('dialog[open]')) (visible(invoker) ? invoker : companionTrigger())?.focus({ preventScroll: true });
    });
  }
  window.visualViewport?.addEventListener('resize', updateViewport);
  window.visualViewport?.addEventListener('scroll', updateViewport);

  // Lay a message out in its own language. An English answer to an Arabic
  // question still reads left to right.
  function setDirection(message) {
    const text = message.textContent;
    const arabic = /^[^a-z\u0600-\u06ff]*[\u0600-\u06ff]/i.test(text) || window.AmrCharacter?.language?.(text) === 'ar-EG';
    if (arabic) { message.dir = 'rtl'; message.lang = 'ar'; }
    else { message.removeAttribute('dir'); message.removeAttribute('lang'); }
  }

  function appendMessage(speaker, text, toolTurn = Boolean(context.tool)) {
    const message = document.createElement('div');
    message.className = 'mascot-msg mascot-msg-' + speaker;
    message.setAttribute('role', 'group');
    message.setAttribute('aria-label', speaker === 'user' ? 'You' : 'Amr');
    if (toolTurn) message.dataset.amrToolTurn = '';
    message.textContent = text;
    setDirection(message);
    thread.appendChild(message);
    return message;
  }

  function updateSend() {
    const draft = input.value.trim();
    routeHint(draft);
    const excess=input.value.length-input.maxLength;
    const over=excess>0;
    send.disabled = input.disabled || !draft || over || (mode === 'ask' && !resultAnswer(draft) && (streaming || !sceneCommand(draft) && Date.now() - lastSubmit < 1500));
    input.setAttribute('aria-invalid',String(over));
    if(over) voiceStatus.textContent=dialogue.arabic(draft)?'تم حفظ النص كاملًا هنا. اختصره إلى 500 حرف قبل الإرسال.':
      'Full draft kept here. Shorten by '+excess+(excess===1?' character':' characters')+' before sending.';
    input.style.height = 'auto';
    if (input.value) input.style.height = Math.min(input.scrollHeight, 108) + 'px';
  }

  function draftTask(tool) {
    if (!tool) return null;
    const api = window.AmrComparisons;
    if (api?.supportsTasks?.(tool.id)) return window.AmrTasks?.key(tool.id);
    // Some tools derive their task from a project or journey, before a
    // result exists. Only retain the same opaque key used by result memory.
    const source=appShell.querySelector('[x-show="currentTab === \''+CSS.escape(tool.id)+'\'"]');
    return source?._x_dataStack ? api?.taskKeyFor?.(tool.id,source) : null;
  }
  function refreshContext(recallRequested = false) {
    const view = window.Alpine?.$data(appShell);
    const tool = !view?.showLanding && view?.viewMode === 'tools' ? view.currentTool : null;
    const chapter = !view?.showLanding && view?.viewMode === 'academy' ? view.activeChapter : null;
    const latest = tool && window.AmrToolActivity?.lastOutcome();
    const saved = tool && !latest && window.AmrToolActivity?.savedForCurrentTask?.();
    const recalling = Boolean(saved && (recallRequested || (context.recalling &&
      saved.tool === context.tool?.id && saved.taskKey === context.outcome?.taskKey)));
    const candidate = latest || (recalling && saved);
    const outcome = candidate?.tool === tool?.id && candidate?.caption ? candidate : null;
    const task = draftTask(tool);
    const scope = JSON.stringify([tool?.id, chapter?.id, outcome?.taskKey, task, memoryScope]);
    const key = JSON.stringify([scope, outcome?.caption, outcome?.comparison?.summary, outcome?.nextStep,
      outcome?.repeated, outcome?.historical, outcome?.savedAt, outcome?.recallScope, outcome?.persisted, saved?.taskKey]);
    const changed = context.key !== key;
    const sameScope = context.scope === scope;
    if (changed && context.key) {
      cancelReply();
      attach.checked=false;
      if (privacy.open) privacy.close();
      privacy.querySelector('.amr-data-preview').textContent='';
      stopVoice();
      if (!sameScope || rehearsal || mode !== 'ask' && outcome) resetMode(!sameScope && !recallRequested,true);
    }
    if (!sameScope) thread.querySelectorAll('[data-amr-tool-turn]').forEach(message => message.remove());
    const history = sameScope ? context.history : [];
    context = { key, scope, history, tool, chapter, outcome, saved, recalling };
    welcome.querySelector('small').textContent = tool ? 'You’re in' : chapter ? 'You’re reading' : 'Explore the book';
    welcome.querySelector('h3').textContent = tool?.label || chapter?.title || 'Ask about the book';
    toolGuide.hidden = !tool;
    welcome.querySelector('p').textContent = tool ? tool.desc || 'Talk through ' + tool.label + ' with me.' :
      chapter ? 'Let’s unpack chapter ' + chapter.id + ' together.' : 'Ask about a chapter, a framework or a tool.';
    panel.classList.toggle('amr-discussing-result', Boolean(outcome));
    resultCard.hidden = !outcome;
    if (outcome) {
      const lookup = window.AmrComparisons?.isLookup?.(outcome.tool);
      let label = outcome.preview ? (outcome.example ? 'Example result' : 'Preview result') :
        lookup ? 'Your search' : 'Your latest result';
      resultCard.setAttribute('aria-label', lookup ? 'Tool search' : 'Tool result');
      if (outcome.historical) label = outcome.recallScope === 'tool' ? 'Last saved in this tool' : 'Saved result for this task';
      if (outcome.historical && outcome.persisted === false) label = 'Earlier result from this visit';
      resultCard.querySelector('strong').textContent = label;
      resultCard.querySelector('p').textContent = outcome.caption;
      const info = resultCard.querySelector('small');
      const when = outcome.historical ? outcome.savedAt : outcome.previousAt;
      info.textContent = outcome.preview ? 'Excluded from history and sync. Confirm the inputs to use this as your baseline.' :
        outcome.persisted === false ? 'Available for this visit. Browser storage is unavailable.' :
        when ? (outcome.historical ? 'Completed ' : 'Compared with ') + savedDate.format(when) : '';
      if (tool?.id === 'dataswamp' && outcome.comparison?.summary && !outcome.preview && !outcome.historical) {
        info.textContent = outcome.comparison.summary + (info.textContent ? ' ' + info.textContent : '');
      }
      const sync = window.AmrMemorySync?.state();
      if (!outcome.preview && sync?.linked && (sync.phase === 'pending' || sync.phase === 'error')) {
        info.textContent = [info.textContent, 'Waiting to sync with your other devices.'].filter(Boolean).join(' · ');
      }
      info.hidden = !info.textContent;
      if (changed || !thread.contains(resultCard)) thread.append(resultCard);
    } else resultCard.remove();
    if (changed) {
      focusCard.hidden=true;
      initialPrompts();updateSend();
      if (panel.open && !streaming) reviewContext();
    }
    syncFinder();
    return changed;
  }
  function syncOpenContext() {
    if (!panel.open) return;
    const follow = atEnd();
    if (refreshContext() && context.outcome) beginConversation();
    updateScroll(follow);
  }
  // Progress can cite several tasks even on the home screen. Its dependency
  // is the set of receipts, independent of the currently open tool.
  function receiptRevision() {
    return JSON.stringify((window.AmrResultMemory?.all() || []).map(r=>
      [r.snapshot.tool,r.snapshot.taskKey,r.savedAt,r.runId,r.taskVersion]));
  }
  function refreshCoachReplies() {
    if (coachRevision===undefined || receiptRevision()===coachRevision) return;
    coachRevision=undefined;
    const old=thread.querySelectorAll('[data-amr-coaching]');
    if (!old.length) return;
    stopVoice();
    endExchange();
    old.forEach(reply=>reply.remove());
    lastCoachQuestion=null;
    if (panel.open) {
      if(mode==='progress') coachAnswer('',false);
      else voiceStatus.textContent='Saved results changed. Ask again for an updated review.';
    }
  }
  window.addEventListener('amr-stored-results-change',event=>{
    if(event.detail?.removed)rehearsals.clear();
    refreshCoachReplies();
  });
  window.addEventListener('pageshow',refreshCoachReplies);
  window.addEventListener('focus',refreshCoachReplies);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) refreshCoachReplies();});
  window.addEventListener('amr-result-memory-change', () => {
    if (window.AmrToolActivity?.lastOutcome()) {
      clearBadge();
      hideNotice();
    }
    syncOpenContext();
    refreshCoachReplies();
  });
  window.addEventListener('hashchange', () => requestAnimationFrame(syncOpenContext));
  window.addEventListener('amr-sync-state', syncOpenContext);
  window.addEventListener('amr-sync-scope-change', () => {
    memoryScope++;
    freshChat();
    if(privacy.open) privacy.close();
    thread.replaceChildren();
    resultCard.remove();
    context={};
    privacy.querySelector('.amr-data-preview').textContent='';
    syncOpenContext();
  });
  window.addEventListener('amr-coach-erased', () => {
    stopVoice();
    memoryScope++;
    resetMode(true);
    // Clear local coaching and rehearsal even when the chat is behind another dialog.
    thread.querySelectorAll('[data-amr-tool-turn]').forEach(message => message.remove());
    context.history = [];
    syncOpenContext();
  });

  function action(label, glyph, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = '<i aria-hidden="true"></i><span></span><i class="fa-solid fa-chevron-right" aria-hidden="true"></i>';
    button.firstElementChild.className = 'fa-solid fa-' + glyph;
    button.querySelector('span').textContent = label;
    button.addEventListener('click', handler);
    prompts.appendChild(button);
    return button;
  }

  function ask(label, question, icon) {
    return action(label, icon, event => submitQuestion(question, event.detail === 0, false));
  }

  function initialPrompts() {
    prompts.replaceChildren();
    const { tool, chapter, outcome, saved } = context;
    shortcuts.hidden = mode !== 'ask';
    if (mode !== 'ask') return modePrompts();
    if (outcome) {
      const lookup = window.AmrComparisons?.isLookup?.(outcome.tool);
      if (lookup && /^No matching /.test(outcome.caption)) {
        ask(nextQuestion, nextQuestion, 'arrow-right');
        return;
      }
      if (outcome.comparison?.summary || outcome.repeated) ask(changeQuestion, changeQuestion, 'arrow-right-arrow-left');
      else ask('Explain this result', 'Explain this result', 'circle-info');
      ask(nextQuestion, nextQuestion, 'arrow-right');
      if (!lookup && !outcome.preview && focusCard.hidden) action('Walk through my numbers', 'calculator', ()=>chooseMode('numbers'));
      return;
    }
    if (saved) ask(saved.persisted === false ? 'Show last result' : savedQuestion, savedQuestion, 'clock-rotate-left');
    if (tool) ask('Connect this tool to the book', 'Which book idea can I apply in ' + tool.label + '?', 'book-open');
    else if (chapter) ask('Explain this chapter', 'What should I take away from chapter ' + chapter.id + ', “' + chapter.title + '”?', 'book-open');
    else ask('Summarize the book', chat.TOPICS[0], 'book-open');
    ask('Explore a framework', 'What are the book’s key frameworks?', 'layer-group');
    if (!conversation && (tool || chapter)) action('Find a tool for my task', 'magnifying-glass', event => showFinder(true, true, event.currentTarget));
  }

  function showPrompts(questions) {
    prompts.replaceChildren();
    shortcuts.hidden = true;
    for (const question of questions.slice(0, 2)) ask(question, question, 'comment');
  }

  function beginConversation() {
    if (conversation) return;
    conversation = true;
    panel.classList.add('amr-has-conversation');
    welcome.hidden = true;
    syncFinder();
  }

  function composerControl(preferred = modeButton) {
    if (preferred.getClientRects().length) return preferred;
    return compactOptions.getClientRects().length ? compactOptions : close;
  }
  function showModes(open, focus) {
    if (open) stopVoice();
    log.hidden = form.hidden = open;
    modeList.hidden = back.hidden = !open;
    syncFinder();
    modeButton.setAttribute('aria-expanded', String(open));
    panel.classList.toggle('amr-choosing', open);
    if (open) {
      modeList.scrollTop = 0;
      for (const option of modeList.querySelectorAll('[data-mode]')) {
        option.setAttribute('aria-pressed', String(option.dataset.mode === mode));
      }
      if (focus) back.focus({preventScroll:true});
    } else {
      updateSend();
      if (focus) composerControl().focus({preventScroll:true});
    }
  }
  for (const [id, [name, glyph, description]] of Object.entries(modes)) {
    const option = document.createElement('button');
    option.type = 'button';
    option.dataset.mode = id;
    option.innerHTML = '<i aria-hidden="true"></i><strong></strong><small></small>';
    option.firstElementChild.className = 'fa-solid fa-' + glyph;
    option.querySelector('strong').textContent = name;
    option.querySelector('small').textContent = description;
    option.addEventListener('click', () => chooseMode(id));
    modeList.appendChild(option);
  }
  modeButton.addEventListener('click', () => showModes(true, true));
  for (const button of shortcuts.querySelectorAll('[data-shortcut]')) {
    button.addEventListener('click', () => chooseMode(button.dataset.shortcut));
  }

  function modeControls() {
    const boardroom = mode === 'boardroom';
    const waiting = boardroom && (!rehearsal || rehearsal.done);
    const title = modes[mode][0];
    modeButton.querySelector('span').textContent = mode === 'ask' ? 'Modes' : title;
    modeButton.setAttribute('aria-label', 'Modes, current mode ' + title);
    perspective.parentElement.hidden = boardroom;
    localLabel.hidden = !boardroom;
    input.parentElement.hidden = waiting;
    input.disabled = waiting;
    input.placeholder = modes[mode][3];
    voiceButton.hidden = !dictationAvailable || waiting;
    updateSend();
  }

  function pauseRehearsal() {
    if(!rehearsal || rehearsal.done)return;
    // A task can change before either version has a saved result. Scope
    // drafts to the exact prompt context and keep only a few recent rounds.
    const key=JSON.stringify([context.key,rehearsal.title]);
    rehearsals.set(key,{round:rehearsal.round,rehearsal,draft:input.value});
    if(rehearsals.size>12)rehearsals.delete(rehearsals.keys().next().value);
  }
  function resetMode(clear,changingContext=false) {
    if(changingContext)pauseRehearsal();
    else rehearsals.clear();
    mode = 'ask';
    rehearsal = null;
    lastCoachQuestion = null;
    input.value = clear ? '' : modeDrafts.get('ask') || '';
    modeDrafts.clear();
    modeControls();
  }

  function chooseMode(id, question='') {
    focusCard.hidden=true;
    if (!Object.hasOwn(modes, id)) return;
    cancelReply();
    askDraft='';
    attach.checked=false;
    stopVoice();
    if (!gallery.hidden) showScenes(false, false);
    if (panel.classList.contains('amr-finding')) showFinder(false, false);
    if (!modeList.hidden) showModes(false, false);
    if (id==='voice') {
      if (mode!=='ask') chooseMode('ask');
      offerMicrophone(false);
      return;
    }
    const destination=['guide','teach','profile','decisions','numbers'].includes(id)?'AmrGuide':
      ['remote','scan','draft','continuity'].includes(id)?'AmrBridge':id==='bank'?'AmrBank':'';
    if (destination) {
      const trigger = composerControl();
      trigger.focus({preventScroll:true});
      if(window[destination]?.open) window[destination].open(trigger,id,question);
      else voiceStatus.textContent='This feature could not load. Please reconnect and retry.';
      return;
    }
    if (id === 'whatif') {
      const trigger = composerControl();
      trigger.focus({preventScroll:true});
      if (window.AmrScenarios?.open) window.AmrScenarios.open(trigger);
      else voiceStatus.textContent = 'What if could not load. Try again after reconnecting.';
      return;
    }
    if (mode==='boardroom') pauseRehearsal();
    else modeDrafts.set(mode, input.value);
    mode = id;
    rehearsal = null;
    lastCoachQuestion = null;
    input.value = modeDrafts.get(id) || '';
    modeControls();
    if (mode === 'ask') {
      initialPrompts();
      updateScroll(true);
      restPortrait();
      composerControl().focus({preventScroll:true});
      return;
    }
    beginConversation();
    if (mode === 'boardroom') {
      presentLocal('Pick a board member. Answer three questions in your own words, then review your pitch. Your answers stay out of saved chat history.', 'Boardroom', true);
    } else if (mode === 'translate') {
      presentLocal('Send a term from a meeting, or try an example. Switch perspectives to see how each side would explain it.', 'Translate', true);
    } else coachAnswer('', true);
  }

  function modePrompts() {
    if (mode === 'boardroom') {
      if (!rehearsal || rehearsal.done) {
        if (rehearsal?.done && navigator.clipboard?.writeText) {
          action('Copy rehearsal notes', 'copy', async () => {
            try {
              await navigator.clipboard.writeText(rehearsal.notes);
              voiceStatus.textContent = 'Rehearsal notes copied.';
            } catch (_) {
              voiceStatus.textContent = 'Select the notes to copy them manually.';
            }
          });
        }
        for (const person of chat.boardroomRoles) {
          const key=JSON.stringify([context.key,person.title]);
          const saved = rehearsals.get(key);
          const resume = saved && saved.round===saved.rehearsal.round;
          action(person.title + ' · ' + person.focus + (resume?' · Resume '+saved.round+'/3':''), 'briefcase', () => {
            stopVoice();
            const subject = context.outcome ?
              (context.outcome.preview ? 'Example · ' : '') + context.outcome.caption :
              context.tool?.label || context.chapter?.title || 'Pitch a small pilot for your bank.';
            rehearsal = resume ? saved.rehearsal : chat.rehearse(person.id, subject);
            input.value = resume ? saved.draft : '';
            rehearsals.delete(key);
            modeControls();
            presentLocal(rehearsal.round===1 ? rehearsal.opening : rehearsal.prompt,
              rehearsal.title + ' · '+rehearsal.round+' of 3', true);
          });
        }
      } else {
        action('Use an example answer', 'pen', () => {
          if (!input.value.trim()) input.value = rehearsal.example;
          else voiceStatus.textContent = 'Clear your draft to use an example.';
          updateSend();
          input.focus();
        });
        action('Change board member', 'people-arrows', () => chooseMode('boardroom'));
      }
      return;
    }
    if (mode === 'translate') {
      ask('SLO', 'SLO', 'language');
      ask('Technical debt', 'Technical debt', 'language');
      return;
    }
    if (mode === 'progress' && window.AmrCoach?.open) {
      action('Review saved results', 'clock-rotate-left', event => openMemory(event.currentTarget, 'results'));
      action('What Amr remembers', 'sliders', event => openMemory(event.currentTarget, 'profile'));
    } else {
      if (mode === 'coach' && window.AmrCoach?.open) {
        const next = window.AmrCoach.next(coachContext(), lastCoachQuestion || '');
        if (next?.tool) action((next.already ? 'Revisit ' : 'Try ') + next.label, 'arrow-right', () => {
          panel.close();
          location.hash = 'tool/' + encodeURIComponent(next.tool);
        });
        action('Explore my next tools', 'route', event => openMemory(event.currentTarget, 'path'));
      } else action('Coach me', 'compass', () => chooseMode('coach'));
      action(mode === 'challenge' ? 'Practise in the boardroom' : 'Challenge me', 'scale-balanced',
        () => chooseMode(mode === 'challenge' ? 'boardroom' : 'challenge'));
    }
  }
  function openMemory(trigger, tab) {
    stopVoice();
    window.AmrCoach.open(trigger, tab);
    document.getElementById('amr-coach')?.addEventListener('close', () => {
      if (panel.open && !trigger.isConnected) composerControl().focus({preventScroll:true});
    }, {once:true});
  }

  // Keep the entire conversation readable from the start. Only the newest
  // answer has live actors. The audience picker and replay never use audio.
  let exchange;
  function endExchange(keepReplay=false) {
    if (!exchange) return;
    const {rows,actors,watch,timer,replay}=exchange;
    clearTimeout(timer);
    for (const actor of actors) { window.AmrArt?.cancel(actor); actor.remove(); }
    for (const row of rows) delete row.dataset.turn;
    if (keepReplay && replay && panel.open && !reducePortrait.matches && window.AmrLife?.mode!=='quiet') return;
    watch.disconnect();
    replay?.remove();
    exchange=null;
  }
  function playExchange(reply) {
    endExchange();
    const rows=[...reply.querySelectorAll('.amr-viewpoint')];
    if (!rows.length || !window.AmrArt || window.safeStorage?.get('amr-page-visible')==='false') return;
    const roles={Business:'business-view',Technology:'technology-view'};
    const speakers=rows.filter(r=>roles[r.dataset.viewpoint]);
    if (!speakers.length) return;
    const still = () => reducePortrait.matches || window.AmrLife?.mode==='quiet';
    if (still()) return;
    const actors=speakers.map(line=>{
      const actor=document.createElement('span');
      actor.className='amr-view-actor';
      actor.setAttribute('aria-hidden','true');
      // Only make room for the actors if playback is requested.
      return actor;
    });
    const watch=new MutationObserver(()=>{if (!reply.isConnected) endExchange();});
    watch.observe(thread,{childList:true});
    const state=exchange={watch,actors,rows};
    function step(i) {
      clearTimeout(state.timer);
      if (exchange!==state || !panel.open || !reply.isConnected || document.hidden || still() || narration || recognition) return;
      if (i >= rows.length) {
        endExchange(true);
        restPortrait();
        return;
      }
      if (!i) speakers.forEach((line,index)=>line.prepend(actors[index]));
      rows.forEach((line,index)=>{
        if (index===i) line.dataset.turn='active';
        else delete line.dataset.turn;
      });
      speakers.forEach((line,index)=>{
        const pose=roles[line.dataset.viewpoint];
        if (line===rows[i]) window.AmrArt.paint(actors[index],pose);
        else if (i===0) window.AmrArt.paint(actors[index],'listen-close');
      });
      if (rows[i]) {
        const pose=roles[rows[i].dataset.viewpoint] || 'agree';
        paintPortrait({pose,discover:true});
        state.timer=setTimeout(()=>step(i+1),Math.min(6000,2200+rows[i].textContent.length*17));
      }
    }
    if (speakers.length===2) {
      const replay=state.replay=document.createElement('button');
      replay.type='button';
      replay.className='amr-replay-views';
      replay.textContent=animatedChat()?'Replay both perspectives':'Play both perspectives';
      replay.onclick=()=>{
        if (narration || recognition || still()) return;
        replay.textContent='Replay both perspectives';
        actors.forEach(a=>window.AmrArt.cancel(a));step(0);
      };
      rows[0].before(replay);
    }
    if (animatedChat()) step(0);
  }
  // End a presentation before a new conversation, input or motion preference.
  function stopPresentation() {
    activeRequest?.portrait.cancel();
    if (exchange) endExchange(true);
    if (panel.open && !narration && !recognition) restPortrait();
  }
  window.addEventListener('amr-mode-change',stopPresentation);
  reducePortrait.addEventListener('change',stopPresentation);
  document.addEventListener('visibilitychange',()=>{if (document.hidden) stopPresentation();});
  function presentLocal(text, source, focusReply) {
    const cues = {
      boardroom: rehearsal?.done ? 'pack-report' : rehearsal ? 'mirror-talk' : 'miniature-bank',
      ask:'key-point', explain:'key-point', challenge:'ask-again', coach:'confirm-step', progress:'read-chart',
      translate:/\btech(?:nical)? debt\b/i.test(lastCoachQuestion) ? 'technical-debt' : 'listen-close'
    };
    const coached = ['coach','challenge','explain','progress','translate'].includes(mode) &&
      cues[mode] !== 'technical-debt' && window.AmrCharacter?.coaching?.(mode, context.outcome, context.tool);
    if (animatedChat()) paintPortrait({pose:coached || cues[mode], discover:true});
    else restPortrait();
    const reply = appendMessage('bot', '', true);
    if (['progress','coach','challenge','explain'].includes(mode)) {
      coachRevision = receiptRevision();
      reply.dataset.amrCoaching = '';
    }
    reply.classList.add('amr-local-answer');
    for (const {title, copy} of chat.answerParts(text)) {
      const line = document.createElement('div');
      line.textContent = copy.trim();
      if (title) {
        line.className = 'amr-viewpoint';
        line.dataset.viewpoint = title;
        const label = document.createElement('strong');
        label.textContent = title;
        line.prepend(label);
      }
      reply.append(line);
    }
    labelAnswer(reply, source);
    playExchange(reply);
    initialPrompts();
    if (focusReply) { reply.tabIndex = -1; reply.focus({preventScroll:true}); }
    revealReply(reply, true);
    updateSend();
  }

  function coachContext() {
    return {
      perspective:perspective.value, tool:context.tool?.id, chapter:context.chapter, outcome:context.outcome
    };
  }
  function coachAnswer(question, focusReply) {
    lastCoachQuestion = question;
    const answer = window.AmrCoach?.answer(mode, question, coachContext());
    presentLocal(answer || 'The coach could not load. Try again after reconnecting.', modes[mode][0], focusReply);
  }
  function readPerspective() {
    const selected = window.AmrCoach?.preferences()?.perspective;
    if (selected) perspective.value = selected;
  }
  window.addEventListener('amr-coach-change', readPerspective);
  perspective.addEventListener('change', () => {
    stopVoice();
    window.AmrCoach?.setPreferences({perspective:perspective.value});
    if (mode === 'ask' && context.outcome) explainResult(resultAnswer('Explain this result'), false);
    else if (lastCoachQuestion !== null) coachAnswer(lastCoachQuestion || (mode === 'progress' ? 'My progress' : ''), false);
  });

  // Offer tasks alongside the composer on the home screen. Reuse this
  // finder as a separate view when a conversation or result needs the space.
  const popular = new Map(Object.entries(window.ToolSearch.tasks));
  // The visible counter updates as the reader types. Screen readers hear
  // only the last count once they have paused, never the whole opening list.
  const searchStatus = panel.querySelector('.amr-search-status');
  let searchTimer;
  function clearSearchNote() {
    clearTimeout(searchTimer);
    searchStatus.textContent = '';
  }
  function searchNote(field, count) {
    clearSearchNote();
    const term = field.value.trim();
    if (!term) return;
    searchTimer = setTimeout(() => {
      if (panel.open && term === field.value.trim() && !field.closest('[hidden]'))
        searchStatus.textContent = count + ' · ' + term;
    }, 450);
  }
  function syncFinder() {
    clearSearchNote();
    const searching = panel.classList.contains('amr-finding');
    const secondary = !modeList.hidden || !gallery.hidden || searching;
    panel.querySelector('.amr-jump').hidden = secondary;
    shortcuts.querySelector('[data-shortcut="guide"]').hidden = !conversation && Boolean(context.tool);
    finder.hidden = !searching;
    find.hidden = secondary;
    panel.querySelector('.amr-book-tasks').hidden=!!(context.tool||context.chapter||conversation||mode!=='ask');
    if(secondary)collapseOptions();
    scenes.hidden = !modeList.hidden || searching;
    heading.textContent = secondary ? 'Amr' : 'Ask Amr';
    subtitle.textContent = !gallery.hidden ? 'Scenes' : !modeList.hidden ? 'Choose a mode' :
      searching ? 'Find the right tool' : context.tool?.label || context.chapter?.title || 'The Bilingual Executive';
  }

  function renderMatches(event) {
    const view = window.Alpine?.$data(appShell);
    const query = finderQuery.value.trim().toLocaleLowerCase();
    const matches = [];
    for (const [group, tools] of Object.entries(view?.tools || {})) {
      for (const tool of tools) {
        const score = window.ToolSearch.rank(tool, group === 'academy' ? 'Learning tools' : group, query);
        if (score >= 0) matches.push({tool, group, rank:-score});
      }
    }
    const results = finder.querySelector('.amr-tool-matches');
    const count = finder.querySelector('.amr-tool-count');
    results.replaceChildren();
    results.classList.toggle('amr-popular', !query);
    if (query) matches.sort((a,b) => a.rank - b.rank || a.tool.label.localeCompare(b.tool.label));
    const rows = query ? matches : [...popular.keys()].map(id => matches.find(row => row.tool.id === id)).filter(Boolean);
    if (query) count.textContent = matches.length ? matches.length + (matches.length === 1 ? ' matching tool' : ' matching tools') : 'No matching tools. Try “data”, “cost” or “risk”.';
    else count.textContent = rows.length ? 'Popular tasks' : 'Loading the toolkit…';
    if (query && !matches.length) {
      const retry=document.createElement('button');
      retry.type='button';retry.className='amr-retry-search';retry.textContent='Show popular tasks';
      retry.onclick=()=>{finderQuery.value='';renderMatches();finderQuery.focus();};
      results.append(retry);
    }
    if (event?.type === 'input') searchNote(finderQuery, count.textContent);
    for (const {tool, group} of rows) {
      const link = document.createElement('a');
      link.href = '#tool/' + encodeURIComponent(tool.id);
      link.innerHTML = '<span></span><small></small><i class="fa-solid fa-arrow-right" aria-hidden="true"></i>';
      const locked = (tool.vip || group === 'sims') && !view.isVipMode;
      link.firstElementChild.textContent = query ? tool.label + (locked ? ' · VIP' : '') : popular.get(tool.id);
      link.querySelector('small').textContent = query ? tool.desc || group : tool.label + (locked ? ' · VIP' : '');
      link.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        if ((!location.hash && !view.activeChapterId && view.currentTab === 'dashboard') ||
            (view.toolRouteId && history.state?.amrChat===location.hash)) {
          event.preventDefault();
          window.BookRoutes.selectTool(view,group,tool);
        }
        panel.close();
      });
      results.appendChild(link);
    }
    if (finder.parentNode === log) log.scrollTop = 0;
    else finder.scrollTop = 0;
  }

  function showFinder(open, focus, source) {
    panel.classList.toggle('amr-finding', open);
    log.hidden = form.hidden = open;
    back.hidden = !open;
    syncFinder();
    if (open) {
      stopVoice();
      if (activeRequest) stopPresentation();
      finderTrigger = source;
      finderQuery.value = '';
      renderMatches();
      if (focus) finderQuery.focus({preventScroll:true});
    } else {
      updateSend();
      if (focus) (finderTrigger?.isConnected && !finderTrigger.hidden ? finderTrigger : close).focus({preventScroll:true});
    }
  }
  function paintThumb(image) {
    image.style.background = image.dataset.poster;
    const id = image.dataset.scene;
    window.AmrPacks?.thumbnail(image,id);
    window.AmrMoments?.thumbnail?.(image,id);
    window.AmrStories?.thumbnail?.(image,id);
    window.AmrContext?.thumbnail?.(image,id);
  }
  // The atlas can be large. Resolve thumbnails only as they enter the list.
  const thumbs = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) if (isIntersecting && target.isConnected) {
      paintThumb(target);
      thumbs.unobserve(target);
    }
  }, {root:sceneList,rootMargin:'100px'}) : null;

  const previewInChat = () => streaming || !pageFigure || document.body.classList.contains('zen-mode') ||
    window.AmrStage?.inWorkspace === false ||
    pageFigure.closest('[data-yielding]') || document.querySelector('[data-amr-page-toggle]')?.getAttribute('aria-pressed') === 'false';
  function playScene(scene) {
    if (scene.kind ? !window.AmrScenes?.allowed(scene.pose) : !window.AmrGallery?.duration(scene.id)) {
      renderScenes();
      return;
    }
    clearSearchNote();
    clearTimeout(gestureTimer);
    // Keep the on-page figure out of the way of controls. His chat
    // avatar can play a scene without undoing the reader's preferences.
    // Closing chat would abort a live reply. Bring that turn back
    // into view and act out the chosen scene on the portrait.
    if (previewInChat()) {
      const pose = scene.kind ? window.AmrScenes?.replay(scene) : scene.id;
      if (!pose) return;
      if (streaming) showScenes(false,true);
      timedPortrait(pose,restPortrait,scene.kind ? 6500 : window.AmrGallery.duration(scene.id) + 800);
      if (!gallery.hidden) gallery.querySelector('.amr-scene-count').textContent = 'In chat · ' + scene.label;
      searchStatus.textContent = 'In chat · ' + scene.label;
      return;
    }
    // Wait until the companion is visible and focus has returned.
    panel.close();
    requestAnimationFrame(() => {
      if (panel.open) return;
      if (scene.kind) window.dispatchEvent(new CustomEvent('amr-scene-preview', {detail:{kind:scene.kind,pose:scene.pose}}));
      else window.dispatchEvent(new CustomEvent('amr-gallery-play', {detail:{id:scene.id}}));
    });
  }
  function renderScenes(event) {
    thumbs?.disconnect();
    sceneList.replaceChildren();
    sceneList.scrollTop = 0;
    const fold = text => text.toLocaleLowerCase().replace(/[‘’]/g, "'");
    const terms = fold(sceneQuery.value.trim()).split(/\s+/);
    const library = window.AmrGallery?.list() || [];
    const current = (window.AmrPose?.scenes || []).filter(s => window.AmrScenes?.allowed?.(s.pose) !== false)
      .map(s => ({kind:s.kind, pose:s.pose, label:s.action, group:'Today', thumbnail:window.AmrArt?.preview?.(s.pose)?.thumbnail}));
    const groups = new Map();
    const gestures = library.filter(scene => scene.group === 'Try a gesture');
    for (const scene of [...gestures, ...current, ...library.filter(scene => scene.group !== 'Try a gesture')]) {
      const words = fold([scene.label,scene.group,scene.id || scene.pose,scene.tip].join(' '));
      if (!terms.every(term => words.includes(term))) continue;
      if (!groups.has(scene.group)) groups.set(scene.group, []);
      groups.get(scene.group).push(scene);
    }
    let total = 0;
    for (const [group, items] of groups) {
      const title = document.createElement('h3');
      title.textContent = group;
      sceneList.append(title);
      for (const scene of items) {
        const button = document.createElement('button');
        button.type = 'button';
        const label = window.AmrPacks?.get(scene.id) ? scene.id + ' · ' + scene.label : scene.label;
        button.setAttribute('aria-label', 'Play ' + label);
        button.innerHTML = '<span aria-hidden="true"></span><span></span><i aria-hidden="true" class="fa-solid fa-play"></i>';
        const image = button.firstElementChild;
        if (scene.thumbnail) {
          image.dataset.scene = scene.id || scene.pose;
          image.dataset.poster = scene.thumbnail;
          if (thumbs) thumbs.observe(image);
          else paintThumb(image);
        } else image.innerHTML = '<i class="fa-regular fa-sun"></i>';
        button.children[1].textContent = label;
        if (scene.tip) {
          button.classList.add('amr-gesture-preview');
          const hint = document.createElement('small');
          hint.textContent = scene.tip;
          button.children[1].append(hint);
          button.setAttribute('aria-label', 'Play ' + label + '. ' + scene.tip);
        }
        button.addEventListener('click', () => playScene(scene));
        sceneList.append(button);
        total++;
      }
    }
    gallery.querySelector('.amr-scene-count').textContent = total ?
      total + (total === 1 ? ' scene. ' : ' scenes. ') + (previewInChat() ? 'Choose one to preview it in chat.' : 'Choose one to play it on the page.') :
      'No matching scenes. Try another word.';
    if (event?.type === 'input') searchNote(sceneQuery, total + (total === 1 ? ' scene' : ' scenes'));
  }
  function showScenes(open, focus) {
    log.hidden = form.hidden = open;
    gallery.hidden = back.hidden = !open;
    scenes.setAttribute('aria-expanded', String(open));
    syncFinder();
    if (open) {
      stopVoice();
      if (activeRequest || gestureTimer) stopPresentation();
      sceneQuery.value = '';
      renderScenes();
      if (focus) back.focus({preventScroll:true});
    } else {
      thumbs?.disconnect();
      sceneList.replaceChildren();
      if (panel.open && previewInChat()) restPortrait();
      if (focus) scenes.focus({preventScroll:true});
    }
  }
  scenes.addEventListener('click', () => showScenes(gallery.hidden, true));
  sceneQuery.addEventListener('input', renderScenes);
  gallery.addEventListener('keydown', event => {
    if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const inSearch = event.target === sceneQuery;
    if (inSearch && event.key === 'Escape' && sceneQuery.value) {
      event.preventDefault();
      event.stopPropagation();
      clearSearchNote();
      sceneQuery.value = '';
      renderScenes();
      return;
    }
    if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
    if (inSearch && event.key !== 'ArrowDown') return;
    const buttons = Array.from(sceneList.querySelectorAll('button'));
    const i = buttons.indexOf(event.target);
    if (!inSearch && i < 0) return;
    const next = event.key === 'ArrowDown' ? buttons[i + 1] :
      event.key === 'ArrowUp' ? buttons[i - 1] || sceneQuery :
      event.key === 'Home' ? buttons[0] : buttons.at(-1);
    if (!next) return;
    event.preventDefault();
    next.focus();
  });
  window.addEventListener('amr-scenes-change', () => { if (!gallery.hidden) renderScenes(); });
  function collapseOptions() {
    panel.classList.remove('amr-options-open');
    compactOptions.setAttribute('aria-expanded','false');
  }
  compactOptions.onclick=e=>{
    const expanded=panel.classList.toggle('amr-options-open');
    e.currentTarget.setAttribute('aria-expanded',String(expanded));
    if(expanded)panel.querySelector('.amr-route')?.focus();
  };
  panel.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&panel.classList.contains('amr-options-open')){
      e.preventDefault();e.stopImmediatePropagation();collapseOptions();compactOptions.focus();
    }
  },true);
  panel.querySelector('.amr-jump').onclick=()=>input.focus();
  input.addEventListener('focus',collapseOptions);
  panel.querySelector('[data-book-find]').onclick=e=>showFinder(true,true,e.currentTarget);
  panel.querySelector('[data-book-read]').onclick=()=>{
    const app=window.Alpine.$data(appShell);
    const open=()=>{
      // The chat opener is gone by the time the reader captures its return target.
      const trigger = [app.$refs.bookRead, companionTrigger()].find(visible);
      trigger?.focus({preventScroll:true});
      app.readBookPdf();
    };
    if(history.state?.bookLayer==='chat') window.addEventListener('popstate',open,{once:true});
    else requestAnimationFrame(open);
    panel.close();
  };
  find.addEventListener('click', () => showFinder(true, true, find));
  back.addEventListener('click', () => {
    if (!gallery.hidden) showScenes(false,true);
    else if (!modeList.hidden) showModes(false,true);
    else showFinder(false,true);
  });
  office.addEventListener('click', () => {
    stopVoice();
    window.AmrOffice?.open(office);
  });
  finderQuery.addEventListener('input', renderMatches);
  finderQuery.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (event.key === 'Escape' && finderQuery.value) {
      event.preventDefault();
      event.stopPropagation();
      clearSearchNote();
      finderQuery.value = '';
      renderMatches();
      return;
    }
    if (!['ArrowDown', 'Enter'].includes(event.key)) return;
    const links = finder.querySelectorAll('.amr-tool-matches a');
    if (!links.length) return;
    event.preventDefault();
    links[0].focus();
  });
  document.addEventListener('alpine:initialized', () => {
    if (!finder.hidden) renderMatches();
  }, { once: true });
  finder.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing && panel.classList.contains('amr-finding')) {
      event.preventDefault();
      event.stopPropagation();
      showFinder(false, true);
    }
  });

  function updateScroll(wasAtEnd) {
    if (wasAtEnd) log.scrollTop = log.scrollHeight;
  }
  function atEnd() { return log.scrollHeight - log.scrollTop - log.clientHeight < 64; }
  function revealReply(reply, follow) {
    if (!follow) return;
    const start = reply.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop - 10;
    log.scrollTop = Math.min(log.scrollHeight - log.clientHeight, start);
  }

  function resultIntent(question) {
    return dialogue.resultIntent(question);
  }

  function resultAnswer(question) {
    const {tool, outcome} = context;
    const intent = resultIntent(question);
    if (!intent) return '';
    if (!tool) return dialogue.arabic(question) ? 'افتح الأداة أولًا لعرض نتيجتها أو مقارنتها.' : 'Open the tool you want to review, then ask me about its result.';
    if (dialogue.arabic(question)) {
      if (!outcome) return 'أكمل تجربة في أداة '+tool.label+' أولًا لعرض النتيجة.';
      const scope = outcome.recallScope==='tool'?'هذه آخر مهمة محفوظة في هذه الأداة. ':'';
      const heading=outcome.preview?'نتيجة تجريبية. ':outcome.historical?'نتيجة محفوظة. ':'آخر نتيجة. ';
      if(intent==='change') {
        if(outcome.preview) return 'هذه معاينة. أكّد القيم وأعد الحساب لمقارنتها بنتيجة محفوظة.';
        const sync=window.AmrMemorySync?.state();
        const prefix=sync?.linked&&sync.phase!=='synced'?'بحسب آخر بيانات متاحة على هذا الجهاز. ':'';
        return scope+prefix+(outcome.comparison?.summary ? 'التغيير مقارنة بالمرة السابقة. '+outcome.comparison.summary :
          outcome.repeated?'النتيجة لم تتغير. '+outcome.caption:'توجد نتيجة واحدة فقط لهذه المهمة. أعد التجربة للمقارنة. '+outcome.caption);
      }
      const next='الخطوة التالية. '+(outcome.nextStep || 'راجع المدخلات ثم جرّب تغيير عامل واحد.');
      return scope+(intent==='next'?next:heading+outcome.caption+(intent==='explain'?'\n'+next:''));
    }
    if (!outcome) return 'Complete a run in ' + tool.label + ' to discuss its result.';
    if (outcome.preview && intent === 'change') return 'This is a preview. Confirm the values and run again to compare with a saved result.';
    if (intent === 'explain') {
      const guide = document.querySelector('[x-show="currentTab === \'' + CSS.escape(tool.id) + '\'"]')
        ?.querySelector('.radar-result-note, .forge-results .forge-field-guide');
      const copy = guide?.innerText?.replace(/^Reading your result\s*/i, '').trim() || outcome.nextStep;
      return (outcome.preview ? 'Preview only. ' : '') + outcome.caption.replace(/\.$/, '') + '. ' + (copy || 'Review the inputs that contributed to this result.');
    }
    // A default form may show the last task from this tool until the reader selects a task.
    const scope = outcome.recallScope === 'tool' ? 'This refers to the last task you completed in ' + tool.label + '. ' : '';
    if (intent === 'recall') return scope + outcome.caption;
    if (intent === 'next') return scope + (outcome.nextStep || 'Review your latest output in ' + tool.label + '.');
    const sync = window.AmrMemorySync?.state();
    const provisional = sync?.linked && sync.phase !== 'synced';
    if (outcome.comparison?.summary) return scope + (provisional ? 'Using the last result available here. ' : '') + outcome.comparison.summary;
    if (outcome.repeated) return scope + 'The last two completed runs produced the same result. ' + outcome.caption;
    if (provisional) return scope + 'This device has one result for this task. Check again after your devices sync. ' + outcome.caption;
    return scope + 'This is the first recorded result for this task. Run it again to compare. ' + outcome.caption;
  }

  function explainResult(text, focusReply) {
    // Keep the tool's own guidance and separate it from the local review questions.
    const guidance = window.AmrCoach?.answer('explain', '', coachContext()) || '';
    const views = chat.answerParts(guidance).filter(part => part.title).map(part => part.title + ' · ' + part.copy);
    const style=persona();
    const lead=style==='friendly' && context.outcome?.tone==='caution' ? 'Let’s look at what you can change. ' : '';
    const concise=style==='executive' || style==='silent' || window.AmrProgress?.experience(context.tool.id)==='experienced';
    presentLocal([lead+text, ...views.slice(0,concise?0:views.length)].join('\n'), context.tool.label, focusReply);
  }

  // Story names and numbered miniature scenes are available in the same library.
  // These commands never send a prompt, record a result or run a tool.
  const stories = [
    ['story-reviewer','reviewer','ai','review','robot'], ['story-dino','dino','dinosaur','priorities'],
    ['story-rabbit','rabbit','deadline'], ['story-octopus','octopus','overload'], ['story-ahwa','ahwa','debrief'],
    ['story-escape','escape','sticky'], ['story-comic','comic','idea'], ['story-retry','retry'],
    ['story-quiet','quiet','bell']
  ];

  let storyIndex = -1;
  function sceneCommand(text) {
    if (/^\/mascot-aura(?:\s|$)/i.test(text)) return {aura:text.slice(12).trim() || '?'};
    return /^(?:\/?dance|\/play(?:\s+([\s\S]+))?)$/i.exec(text);
  }
  function sceneFor(name) {
    const library = window.AmrGallery?.list() || [];
    const allowed = id => library.find(scene => scene.id === id);
    if (!name) {
      for (let step = 1; step <= stories.length; step++) {
        const index = (storyIndex + step) % stories.length;
        const scene = allowed(stories[index][0]);
        if (scene) { storyIndex = index; return scene; }
      }
      return;
    }
    const key = name.trim().toLowerCase();
    if (/^x\d{3}$/.test(key)) return allowed(key);
    const index = stories.findIndex(row => row.includes(key));
    if (index < 0) return library.find(s => s.id.toLowerCase() === key || s.label.toLowerCase() === key);
    const scene = allowed(stories[index][0]);
    if (scene) storyIndex = index;
    return scene;
  }
  function performCommand(command) {
    if (command.aura) return window.AmrRest?.setAura(command.aura) || 'Try /mascot-aura #16867c or /mascot-aura off.';
    const dance = !command[0].toLowerCase().startsWith('/play');
    const scene = !dance && sceneFor(command[1]);
    if (!dance && !scene) {
      const key = command[1]?.trim().toLowerCase() || '';
      const match = key.length > 1 && window.AmrGallery?.list()?.find(s => s.label.toLowerCase().includes(key) || s.id.startsWith(key));
      return match ? 'Scene unavailable. Try /play ' + match.id + ' for ' + match.label + '.' : 'Scene unavailable. Try /play or choose one from Scenes.';
    }
    if (!responsivePortrait()) return 'Motion is off. Check reduced motion in your device and Amr settings.';
    window.AmrInteractions?.record?.('played');
    if (dance) {
      for (const beat of ['wave','cheer','spin']) window.AmrArt?.warm?.(beat,{complete:true});
      gesture('wave', () => gesture('cheer', () => gesture('spin'), 1000), 800);
      return 'Amr dances.';
    }
    gesture(scene.id);
    return 'Amr · ' + scene.label;
  }

  function submitQuestion(value, focusReply = false, clearDraft = true) {
    if (value?.trim()) focusCard.hidden=true;
    const question = value.trim();
    if (!question || input.disabled || value.length>input.maxLength) return;
    const command = mode === 'ask' && sceneCommand(question);
    if (command) {
      if (streaming) return;
      stopVoice();
      stopPresentation();
      if (clearDraft) input.value = '';
      voiceStatus.textContent = performCommand(command);
      updateSend();
      return;
    }
    const selectedMode = mode;
    refreshContext(mode === 'ask' && Boolean(resultIntent(question)));
    if (mode !== selectedMode) return;
    const guide=mode==='ask' && askDraft!==question && dialogue.guideCommand(question);
    if(guide==='cancel') {
      cancelReply();stopVoice();
      if(clearDraft)input.value='';
      voiceStatus.textContent=dialogue.arabic(question)?'تم الإلغاء.':'Canceled.';
      gesture('agree');
      updateSend();
      return;
    }
    if(guide==='offer') {
      stopVoice();
      gesture('listen-close');
      voiceStatus.textContent='Choose a mode or ask without switching. Your draft is still here.';
      prompts.replaceChildren();
      const option=window.AmrGuide?.intent(question);
      if(option) action(modes[option][0],'route',()=>chooseMode(option,question));
      action('Keep editing in Ask','comments',()=>{
        askDraft=input.value.trim();
        gesture('agree');
        initialPrompts();
        voiceStatus.textContent='Check the privacy setting, then send when ready.';
        updateSend();
        input.focus();
      });
      updateSend();
      return;
    }
    if (guide) {
      chooseMode(guide,question);
      updateSend();
      return;
    }
    const answer = mode === 'ask' && (resultAnswer(question) || dialogue.arabicHelp(question));
    if (mode === 'ask' && !answer && (streaming || Date.now() - lastSubmit < 1500)) return;
    const submittedContext = context.key;
    const localOnly=offlineDraft || !chat.canTryOnline || navigator.onLine===false;
    askDraft='';
    beginConversation();
    showPrompts([]);
    stopVoice(true);
    if (session) {
      session.waiting=true;
      startTalk.disabled=true;
      startTalk.textContent='Waiting for reply';
    }
    const submittedMessage=appendMessage('user', question, mode !== 'ask' || Boolean(context.tool));
    if (clearDraft) input.value = '';
    if (animatedChat()) window.Alpine?.store('haptics')?.fire('tap');
    if (mode === 'boardroom') {
      const response = rehearsal.respond(question);
      const round = rehearsal.done ? 'Review' : rehearsal.round + ' of 3';
      modeControls();
      presentLocal(response, rehearsal.title + ' · ' + round, focusReply || rehearsal.done);
      return;
    }
    if (mode !== 'ask') return coachAnswer(question, focusReply);
    if (answer) {
      if (context.outcome && resultIntent(question) === 'explain' && !dialogue.arabic(question)) return explainResult(answer, focusReply);
      const reply = appendMessage('bot', answer);
      labelAnswer(reply, context.tool?.label || (dialogue.arabic(question)?'دليل الكتاب':'Amr · On this device'));
      initialPrompts();
      if (focusReply) { reply.tabIndex = -1; reply.focus({preventScroll:true}); }
      revealReply(reply, true);
      updateSend();
      return;
    }
    lastSubmit = Date.now();
    streaming = true;
    updateSend();
    const reply = appendMessage('bot', 'Amr is thinking…');
    const controller=new AbortController();
    const response = replyPortrait(question, submittedContext);
    activeRequest={controller,reply,portrait:response};
    reply.setAttribute('aria-busy', 'true');
    if (focusReply) { reply.tabIndex = -1; reply.focus({ preventScroll: true }); }
    updateScroll(true);

    function finish(error = false, text = '') {
      activeRequest=null;
      streaming = false;
      reply.removeAttribute('aria-busy');
      response.finish(error, text);
      updateSend();
      clearTimeout(promptTimer);
      promptTimer = setTimeout(() => {
        updateSend();
        prompts?.querySelectorAll('button').forEach(button => { button.disabled = false; });
      }, Math.max(0, 1500 - (Date.now() - lastSubmit)));
    }

    const { tool, chapter, outcome } = context;
    const readingContext = tool ? 'Current tool: ' + tool.label :
      chapter ? 'Current chapter: ' + chapter.id + ', ' + chapter.title : '';
    const facts = [readingContext, perspective.value === 'both'
      ? 'When useful, explain both the business impact and the technical implementation.'
      : 'Explain for a ' + perspective.value + ' audience. Use plain language and give one practical next step.'];
    const style=persona();
    if (style==='executive') facts.push('Lead with a short takeaway and the decision. Keep material caveats.');
    if (style==='friendly') facts.push('Use a warm, conversational tone. Avoid automatic praise.');
    if (style==='mentor') facts.push('Explain one step at a time with a relevant example.');
    const included=!localOnly && attach.checked ? dialogue.preview(outcome) : [];
    attach.checked=false;
    facts.push(...included);
    // Attached questions and replies never enter subsequent general or unshared turns.
    const turns=tool ? [] : remember.checked ? undefined : temporaryHistory;
    updateSend();
    chat.streamChat(question, text => {
      if (controller.signal.aborted || !reply.isConnected) return;
      response.write(text);
      const follow = atEnd();
      reply.textContent = text;
      setDirection(reply);
      if (mode === 'ask') revealReply(reply, follow);
    }, (answer, result, info) => {
      if(controller.signal.aborted) return;
      if (turns===undefined && info.source==='server') {
        submittedMessage.dataset.amrSaved='';
        reply.dataset.amrSaved='';
      }
      if(info.source==='kb') {
        clearTimeout(retryTimer);
        retryTimer=setTimeout(updateSend,8100);
      }
      const follow = atEnd();
      // Only the bundled book entries include trusted HTML. Remote answers are escaped before formatting.
      reply.innerHTML = info.source === 'kb' ? answer : renderText(answer);
      setDirection(reply);
      labelAnswer(reply, info.source === 'kb' ? (dialogue.arabic(question)?'عمرو · الدليل المحلي':'Amr · Built-in book guide') : 'Amr');
      if (mode === 'ask') {
        if (submittedContext !== context.key || context.outcome) initialPrompts();
        else showPrompts(chat.getFollowUps(result.matches.map(match => match.entry.cat)).filter(item => item !== question));
        if (!context.outcome && Date.now() - lastSubmit < 1500) prompts.querySelectorAll('button').forEach(button => { button.disabled = true; });
      }
      // The deliberate offline guide is a normal answer. A failed online
      // request that fell back to the guide deserves a different expression.
      finish(info.source === 'kb' && !localOnly, info.source === 'kb' ? '' : answer);
      if (mode === 'ask' && reply.isConnected && submittedContext === context.key) {
        revealReply(reply, follow);
        if (panel.open) playCue(620);
      }
    }, error => {
      if (controller.signal.aborted) return;
      stopVoice();
      const follow = atEnd();
      reply.textContent = error?.message === 'rate_limited'
        ? 'The chat limit has been reached. Please try again later.'
        : 'Amr couldn’t finish that answer. Please try your question again.';
      setDirection(reply);
      if (mode === 'ask' && (submittedContext !== context.key || context.outcome)) initialPrompts();
      if (mode === 'ask' && submittedContext === context.key) action('Edit my question', 'pen', () => {
        if (!input.value.trim()) input.value = question;
        updateSend();
        input.focus();
      });
      finish(true);
      if (mode === 'ask') updateScroll(follow);
    }, facts.filter(Boolean).join('\n'), turns,controller.signal,localOnly);
  }

  window.addEventListener('offline', updateSend);
  window.addEventListener('online', updateSend);
  input.addEventListener('input', () => {
    if (exchange || gestureTimer || streaming) stopPresentation();
    if(askDraft && input.value.trim()!==askDraft) askDraft='';
    // Typing takes over even in the brief gap between a spoken reply and
    // the next hands-free capture. Deleting the edit must not reopen the mic.
    if (session?.auto || session?.waiting || browserVoicePrompt) stopVoice();
    else if (recognition || narration) stopVoice(true);
    voiceStatus.textContent = '';
    updateSend();
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  form.addEventListener('submit', event => { event.preventDefault(); submitQuestion(input.value); });

  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voiceButton = form.querySelector('.mascot-voice-btn');
  const policy = document.permissionsPolicy || document.featurePolicy;
  const dictationAvailable = Speech && policy?.allowsFeature?.('microphone') !== false;
  const playbackAvailable = window.speechSynthesis && window.SpeechSynthesisUtterance;
  const welcomeListen=welcome.querySelector('.amr-welcome-listen');
  welcomeListen.hidden=!playbackAvailable;
  welcomeListen.onclick=()=>readAnswer(welcomeListen,[
    'Hi, I’m Amr.',welcome.querySelector('h3').textContent,welcome.querySelector('p').textContent
  ].join(' '));
  const talkBox=form.querySelector('.amr-talk'),intro=talkBox.querySelector('.amr-talk-intro');
  const microphoneLanguage=talkBox.querySelector('.amr-spoken-language');
  if (navigator.language?.toLowerCase().startsWith('ar')) microphoneLanguage.value='ar-EG';
  microphoneLanguage.onchange=()=>{talkBox.querySelector('.amr-ar-hint').hidden=microphoneLanguage.value!=='ar-EG';};
  microphoneLanguage.onchange();
  const handsFree=intro.querySelector('input'),startTalk=talkBox.querySelector('.amr-talk-start'),endTalk=talkBox.querySelector('.amr-talk-stop');
  let session,again,dictationOnly=false;
  function offerMicrophone(once) {
    stopVoice();
    if (window.AmrBehavior?.silent()) once=true;
    dictationOnly=once;
    intro.hidden=talkBox.hidden=false;
    intro.scrollTop=0;
    handsFree.checked=false;
    handsFree.parentElement.hidden=once;
    startTalk.textContent=once?'Start dictation':'Start voice';
    startTalk.disabled=!dictationAvailable || (!once && !playbackAvailable);
    if(startTalk.disabled) voiceStatus.textContent='Voice chat needs both speech recognition and playback. Typing still works.';
    (startTalk.disabled?endTalk:startTalk).focus({preventScroll:true});
  }
  function available(playback=false) {
    // Boardroom role selection and the final review disable typing. Their
    // Listen controls still work, but neither screen may open a microphone.
    return panel.open && !document.hidden && !document.querySelector('dialog[open]:not(#amr-chat)') && (playback || !input.disabled);
  }
  function standby() {
    startTalk.disabled=false;
    startTalk.textContent=session?'Speak again':'Start voice';
    endTalk.textContent=session?'End voice':'Cancel';
  }
  function micControl(label='Dictate a question',active=false) {
    voiceButton.title=label;
    voiceButton.setAttribute('aria-label',label);
    voiceButton.setAttribute('aria-pressed',String(active));
  }
  endTalk.onclick=()=>{const trigger=dictationOnly?voiceButton:modeButton;stopVoice();updateSend();composerControl(trigger).focus({preventScroll:true});};
  startTalk.onclick=()=>{
    if (recognition) return recognition.stop();
    if (!available() || streaming) {voiceStatus.textContent='Finish the current reply first.';return;}
    if (dictationOnly) {
      listen();
      voiceButton.focus({preventScroll:true});
      return;
    }
    if (!session) session={auto:handsFree.checked && !input.value.trim(),waiting:false};
    if (session.auto && input.value.trim()) session.auto=false;
    intro.hidden=true;
    listen();
  };
  new MutationObserver(()=>{if ((session || narration || recognition) && !available(!!narration)) stopVoice();})
    .observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
  window.addEventListener('amr-note-ready',event=>{
    const note=event.detail?.text?.trim();
    if (!note || !panel.open) return event.preventDefault();
    const draft=mode==='ask'?input.value:modeDrafts.get('ask')||'';
    const value=[draft.trimEnd(),note].filter(Boolean).join('\n');
    if (value.length>input.maxLength) return event.preventDefault();
    chooseMode('ask');
    document.getElementById('amr-office')?.close();
    input.value=value;
    updateSend();
    voiceStatus.textContent='Note added. Review it before sending.';
    requestAnimationFrame(()=>input.focus({preventScroll:true}));
  });
  let narration = null;
  function stopVoice(keepSession=false) {
    window.AmrNaturalVoice?.dismiss();
    clearTimeout(again);
    if (browserVoicePrompt) {
      browserVoicePrompt.textContent='Listen';
      browserVoicePrompt=null;
    }
    if (keepSession!==true) {session=null;dictationOnly=false;talkBox.hidden=true;}
    standby();
    const active = recognition;
    recognition = null;
    if (active) {
      try { active.abort(); } catch { /* The OS may already have shut the mic down. */ }
      paintPortrait({pose:'at-rest'});
    }
    micControl();
    voiceStatus.textContent = '';
    if (narration) {
      const current=narration;
      current.end();
      const synth=window.speechSynthesis;
      try {
        synth.cancel();
        if (current.requestedPause && synth.paused && !synth.pending) synth.resume();
      } catch { /* An interrupted audio session may already have closed. */ }
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopVoice(); });
  window.addEventListener('pagehide', stopVoice);
  voiceButton.hidden = !dictationAvailable;
  modeControls();
  voiceButton.addEventListener('click',()=>{
    if (session?.waiting) voiceStatus.textContent='Finish or stop the current reply first.';
    else if(recognition || session) listen();
    else offerMicrophone(true);
  });
  function micError(error) {
    switch(error) {
      case 'not-allowed': case 'NotAllowedError':
        return 'Microphone blocked. Check browser permissions.';
      case 'audio-capture': return 'No microphone is available. Check audio input.';
      case 'no-speech': return 'No speech detected. Tap the mic to retry.';
      case 'network': return 'Voice connection lost. Retry or type instead.';
      case 'language-not-supported': return 'Speech unavailable. Try a different language.';
      case 'aborted': return 'Dictation stopped. Tap the mic to try again.';
      default: return 'Dictation unavailable. Type your question instead.';
    }
  }
  function listen() {
    if (recognition) { recognition.stop(); return; }
    stopVoice(!!session);
    if (!available()) return stopVoice();
    stopPresentation();
    const draft = input.value.trimEnd();
    if (draft && session) session.auto=false;
    let final=false,started=false,finishing=false,timer;
    try {
      const mic = new Speech();
      // Only the active capture owns the timer and draft. Some mobile
      // engines omit end after interruption or throw from stop/abort.
      const capture=recognition={
        abort() { clearTimeout(timer);mic.abort(); },
        stop() {
          if (!started) return stopVoice();
          if (finishing) return;
          awaitFinal();
          try { mic.stop(); } catch { interrupted(); }
        }
      };
      function interrupted() {
        if (recognition!==capture) return;
        stopVoice();
        voiceStatus.textContent=started?'Dictation stopped. Review your draft or try again.':
          'Microphone did not start. Check access or type your question.';
        updateSend();
      }
      function awaitFinal() {
        if (recognition!==capture || finishing) return;
        finishing=true;
        clearTimeout(timer);
        timer=setTimeout(interrupted,4000);
        voiceStatus.textContent='Finishing dictation…';
      }
      function ready() {
        if (recognition!==capture || started || finishing) return;
        started=true;
        clearTimeout(timer);
        paintPortrait({pose:'listen-close'});
        voiceStatus.textContent = session?.auto?'Listening… Auto-send is on.':'Listening… Tap mic to finish.';
        if (session) startTalk.textContent='Finish speaking';
        micControl('Finish dictation',true);
      }
      mic.interimResults = true;
      mic.lang = microphoneLanguage.value;
      mic.onstart=mic.onaudiostart=ready;
      mic.onaudioend=awaitFinal;
      mic.onresult = event => {
        if (recognition !== capture) return;
        ready();
        const words = Array.from(event.results, result => result[0].transcript).join(' ');
        final=!!words.trim() && Array.from(event.results).every(result=>result.isFinal) && words.length<=input.maxLength;
        input.value = [draft, words].filter(Boolean).join(' ');
        updateSend();
      };
      mic.onend = mic.onerror = event => {
        if (recognition !== capture) return;
        clearTimeout(timer);
        recognition = null;
        standby();
        micControl();
        paintPortrait({pose:'at-rest'});
        if(input.value.length>input.maxLength) { stopVoice();updateSend();return; }
        if(event.error) {
          stopVoice();
          voiceStatus.textContent=micError(event.error);
          return;
        }
        if (session?.auto && final && !draft && available() && !streaming && Date.now()-lastSubmit>=1500) {
          submitQuestion(input.value);
          return;
        }
        voiceStatus.textContent = input.value.trim()?'Review and send when ready.':'';
      };
      voiceStatus.textContent='Waiting for mic access…';
      if (session) startTalk.textContent='Cancel request';
      micControl('Cancel microphone request');
      timer=setTimeout(interrupted,30000);
      mic.start();
    } catch (error) {
      stopVoice();
      voiceStatus.textContent = micError(error.name);
    }
  }

  // Use short natural sentences for engines that stop mid-paragraph. Keep
  // neighbouring lines in one utterance only when the language is the same.
  function spokenLines(text) {
    const lines=[];
    for (const sentence of text.split(/(?<=[.!?؟])\s+|\n+/u)) {
      const trimmed=sentence.trim();
      if (!trimmed) continue;
      const lang=window.AmrCharacter?.language?.(trimmed) || 'en-US';
      let first=true;
      for (const word of trimmed.split(/\s+/u)) {
        const prior=lines.at(-1);
        // Preserve the breath between a heading and a following sentence.
        const gap=first && prior && !/[.!?؟:،,؛;…]$/u.test(prior.text)?'. ':' ';
        if (prior && prior.lang===lang && prior.text.length+word.length+gap.length<=190) prior.text+=gap+word;
        else lines.push({lang,text:word});
        first=false;
      }
    }
    return lines;
  }

  const natural = window.AmrNaturalVoice;
  let voiceCheck,browserVoicePrompt,preferredEnglish=natural?.device || '';
  const retryVoice=new WeakMap();
  const voiceId=v=>v.voiceURI || v.name;
  function browserVoices() {
    try { return window.speechSynthesis?.getVoices?.() || []; }
    catch { return []; }
  }
  if (playbackAvailable) browserVoices(); // Prime asynchronous voice lists without playing sound.
  function installedVoices(lang,voices=browserVoices()) {
    const normalize=code=>String(code).toLowerCase().replace(/_/g,'-');
    const locale=normalize(lang),language=locale.split('-')[0];
    const local=voices.filter(v=>v.localService && normalize(v.lang).split('-')[0]===language);
    const rank=v=>language==='en' && preferredEnglish && voiceId(v)===preferredEnglish ? -1 :
      (normalize(v.lang)===locale?0:2)+(v.default?0:1);
    return local.sort((a,b)=>rank(a)-rank(b));
  }

  function clearVoiceCheck() {
    if (!voiceCheck) return;
    const {reply,refresh,started}=voiceCheck;
    voiceCheck=null;
    window.speechSynthesis?.removeEventListener?.('voiceschanged',refresh);
    reply.remove();
    if (started && !thread.querySelector('.mascot-msg') && !context.outcome) {
      conversation=false;
      panel.classList.remove('amr-has-conversation');
      welcome.hidden=false;
      syncFinder();
    }
  }

  function showVoiceCheck() {
    stopVoice();
    if (window.AmrBehavior?.silent()) {
      voiceStatus.textContent='Spoken replies are off in Silent. Choose another personality in More options to listen.';
      return;
    }
    clearVoiceCheck();
    if (!gallery.hidden) showScenes(false, false);
    if (panel.classList.contains('amr-finding')) showFinder(false, false);
    if (!modeList.hidden) showModes(false,false);
    const started=!conversation;
    beginConversation();
    // This is a disposable local reply. No question or chat history entry.
    const reply=appendMessage('bot','Hi, I’m Amr. Let’s take a look at your results together.',false);
    reply.classList.add('amr-voice-check');
    const listen=labelAnswer(reply,'Voice check');
    const label=document.createElement('label'),select=document.createElement('select');
    const help=document.createElement('p');
    help.setAttribute('role','status');
    label.append('English voice',select);
    reply.append(label,help);
    function refresh() {
      const voices=installedVoices('en-US');
      label.hidden=!listen || (!natural && voices.length<2);
      const options=voices.map(v=>new Option(v.name,voiceId(v)));
      if (natural) options.unshift(new Option('Amr · Natural male','amr-male'));
      select.replaceChildren(...options);
      if (natural?.selected) select.value='amr-male';
      else if (voices.length) select.value=voiceId(voices[0]);
      help.textContent=natural?.selected && listen ?
        'Tap Listen for a short preview. '+(natural.installed?'English replies use this voice on this device.':'Full replies need a one-time download of about 66 MB.') :
        !listen?'Speech playback is unavailable in this browser. Open the link in Chrome or Safari.':
        !voices.length?'Tap Listen to try the browser voice. Your browser may process text online.':
        'Tap Listen. If it’s silent, check media volume and Bluetooth output.'+(voices.length>1?' You can also try another voice.':'');
    }
    select.onchange=()=>{
      stopVoice();
      if (natural && select.value==='amr-male') {
        natural.chooseMale();
        preferredEnglish='';
      } else {
        preferredEnglish=select.value;
        natural?.chooseDevice(preferredEnglish);
      }
      refresh();
      retryVoice.delete(listen);
      listen.textContent='Listen';
    };
    voiceCheck={reply,refresh,started};
    window.speechSynthesis?.addEventListener?.('voiceschanged',refresh);
    refresh();
    reply.tabIndex=-1;
    (listen || reply).focus({preventScroll:true});
    revealReply(reply,true);
  }

  // Only an explicitly started session can read a reply or reopen the mic.
  function readAnswer(button, text, conversation=null, approved=false) {
    if (window.AmrBehavior?.silent()) return;
    const same=narration?.button===button;
    const authorized=!conversation && browserVoicePrompt===button;
    stopVoice(!!conversation);
    if (same || !available(true)) return;
    stopPresentation();
    const lines=spokenLines(text);
    if (!lines.length) return;
    const sample=voiceCheck?.reply.contains(button) === true;
    const male=natural?.selected && lines.some(line=>line.lang.startsWith('en'));
    // A tap on the preview reads a small recording. Ask before fetching the
    // larger on-device model, even when a voice conversation started the turn.
    function offerVoice(retry=false) {
      stopVoice();
      natural.prompt(button,()=>readAnswer(button,text,null,true),()=>{
        natural.chooseDevice('');
        preferredEnglish='';
        voiceCheck?.refresh();
        readAnswer(button,text);
      },retry);
    }
    if (male && !sample && !approved && !natural.installed) return offerVoice();
    let audio;
    if (male) {
      try { audio=natural.open(button); }
      catch { return offerVoice(true); }
    }
    if (conversation) startTalk.textContent='Interrupt & speak';
    const synth=window.speechSynthesis;
    const pause=document.createElement('button');
    pause.type='button';
    pause.className='amr-pause-answer';
    pause.textContent='Pause';
    pause.disabled=true;
    if (synth.pause && synth.resume) button.before(pause);
    let timer,utterance;
    const current={
      button,
      end() {
        if (narration!==current) return;
        narration=null;
        audio?.close();
        clearInterval(timer);
        window.AmrCharacter?.speak(sprite,false);
        panel.classList.remove('amr-speaking');
        portrait.setAttribute('aria-label','Wave to Amr');
        portrait.title='Wave to Amr';
        if (document.activeElement===pause) button.focus({preventScroll:true});
        pause.remove();
        button.textContent='Listen';
        button.setAttribute('aria-pressed','false');
      }
    };
    narration=current;
    panel.classList.add('amr-speaking');
    portrait.setAttribute('aria-label','Stop reading aloud');
    portrait.title='Stop reading aloud';
    button.textContent='Stop';
    button.setAttribute('aria-pressed','true');

    function failed(reason,voice) {
      if (narration!==current) return;
      stopVoice();
      button.textContent='Retry';
      if (reason==='interrupted' || reason==='canceled')
        voiceStatus.textContent='Playback interrupted. Tap Retry.';
      else if (reason==='not-allowed' || reason==='NotAllowedError')
        voiceStatus.textContent='Playback blocked. Tap Retry to play directly.';
      else {
        if (voice) retryVoice.set(button,voiceId(voice));
        voiceStatus.textContent='Voice did not play. Check device speech settings and tap Retry.';
      }
    }
    function readLine(index) {
      if (narration!==current) return;
      const line=lines[index];
      if (!line) {
        current.end();
        voiceStatus.textContent='';
        retryVoice.delete(button);
        standby();
        if (!conversation?.auto || conversation!==session) return;
        again=setTimeout(()=>{
          if (session===conversation && !recognition && !narration && !input.value.trim() && available()) listen();
        },Math.max(360,1550-(Date.now()-lastSubmit)));
        return;
      }
      if (audio && line.lang.startsWith('en')) {
        const next=lines[index+1];
        const active=()=>narration===current;
        const status='Reading with Amr…';
        let paused=false;
        pause.disabled=true;
        pause.textContent='Pause';
        const preparing=()=>index ? 'Preparing the next part…' : 'Preparing Amr’s voice…';
        voiceStatus.textContent=preparing();
        const queued=performance.now();
        timer=setInterval(()=>{
          if (!active() || !available(true)) return stopVoice();
          if (voiceStatus.textContent.startsWith('Preparing') && performance.now()-queued>4000) {
            voiceStatus.textContent=preparing()+' '+Math.floor((performance.now()-queued)/1000)+'s';
          }
        },3000);
        pause.onclick=async()=>{
          if (!active() || pause.disabled) return;
          pause.disabled=true;
          const update=held=>{
            if (!active()) return;
            paused=held;
            pause.disabled=false;
            pause.textContent=paused?'Resume':'Pause';
            voiceStatus.textContent=paused?'Paused':status;
            window.AmrCharacter?.speechEvent(sprite,paused?'pause':'resume');
          };
          try {
            if (paused) {
              voiceStatus.textContent='Resuming…';
              await audio.resume(()=>update(false));
            } else {
              await audio.pause();
              update(true);
            }
          } catch { if (active()) failed('interrupted'); }
        };
        audio.read(line.text,{
          sample, ahead:next?.lang.startsWith('en')?next.text:null,
          progress:value=>{
            if (active()) voiceStatus.textContent=value>=90?preparing():
              'Loading Amr’s voice · '+Math.round(value)+'%';
          },
          start:duration=>{
            clearInterval(timer);
            if (!active()) return;
            if (!available(true)) return stopVoice();
            voiceStatus.textContent=status;
            pause.disabled=false;
            const words=line.text.trim().split(/\s+/u).length;
            const rate=Math.max(.65,Math.min(1.5,words/(duration*2.55)));
            window.AmrCharacter?.speak(sprite,true,line.text,rate,'amr-male');
          },
          end:()=>{
            if (!active()) return;
            if (paused || !available(true)) return stopVoice();
            window.AmrCharacter?.speechEvent(sprite,'end',{});
            readLine(index+1);
          },
          fail:reason=>{
            if (!active()) return;
            if (!available(true)) return stopVoice();
            if (reason==='interrupted') return failed(reason);
            offerVoice(true);
          }
        });
        return;
      }
      const voices=browserVoices(),pool=installedVoices(line.lang,voices);
      const chosen=pool.find(v=>voiceId(v)!==retryVoice.get(button)) || pool[0];
      // Some Android browsers expose an empty list until the first native
      // speak. Keep that call in the tap. A known remote-only match needs
      // explicit, one-reply confirmation and can never be auto-authorized.
      if (!chosen && !authorized && voices.some(v=>v.localService===false &&
        String(v.lang).toLowerCase().split(/[-_]/)[0]===line.lang.split('-')[0])) {
        stopVoice();
        browserVoicePrompt=button;
        button.textContent='Use browser voice';
        voiceStatus.textContent='Your browser may process this reply online. Tap Use browser voice to continue.';
        return;
      }
      let u;
      try {
        u=utterance=new window.SpeechSynthesisUtterance(line.text);
        if (chosen) u.voice=chosen;
        u.lang=chosen?.lang || line.lang;
        u.volume=1;
        if (chosen && voiceCheck?.reply.contains(button) && line.lang==='en-US')
          voiceCheck.reply.querySelector('select').value=voiceId(chosen);
      } catch (error) { return failed(error.name,chosen); }
      voiceStatus.textContent='Starting voice…';
      let started=false,paused=false;
      const live=()=>narration===current && utterance===u;
      function start() {
        if (!live() || started) return;
        started=true;
        voiceStatus.textContent=chosen?'Reading aloud…':'Browser voice may process text online.';
        pause.disabled=false;
        pause.textContent='Pause';
        window.AmrCharacter?.speak(sprite,true,line.text,u.rate,u.voice?.voiceURI || u.lang);
      }
      function setPaused(value) {
        if (!live() || value===paused) return;
        if (!started) start();
        paused=value;
        if (!paused) current.requestedPause=false;
        pause.textContent=paused?'Resume':'Pause';
        window.AmrCharacter?.speechEvent(sprite,paused?'pause':'resume');
      }
      pause.onclick=()=>{
        if (!live()) return;
        try {
          current.requestedPause=!paused;
          if (paused) synth.resume();
          else synth.pause();
          if (typeof synth.paused==='boolean') setPaused(synth.paused);
        } catch {
          current.requestedPause=paused;
          voiceStatus.textContent='Pause is unavailable in this browser. Tap Stop to interrupt.';
        }
      };
      u.onstart=start;
      u.onpause=()=>setPaused(true);
      u.onresume=()=>setPaused(false);
      u.onboundary=event=>{
        if (!live()) return;
        start();
        window.AmrCharacter?.speechEvent(sprite,'boundary',event);
      };
      u.onend=event=>{
        if (!live()) return;
        // A phone can end an utterance while paused instead of reporting
        // an error. A partial reply must never arm the next hands-free turn.
        if (!available(true)) return stopVoice();
        if (paused || current.requestedPause || synth.paused) return failed('interrupted');
        if (!started || (event?.elapsedTime===0 && performance.now()-queuedAt<80 && line.text.length>5))
          return failed('silent',chosen);
        clearInterval(timer);
        pause.disabled=true;
        window.AmrCharacter?.speechEvent(sprite,'end',event);
        readLine(index+1);
      };
      u.onerror=event=>{if (live()) failed(event?.error,chosen);};
      // Some phone voices report only speaking/paused. Never infer successful
      // completion from silence, since doing so could reopen a hands-free mic.
      const queuedAt=performance.now();
      let silentAt=0;
      timer=setInterval(()=>{
        if (!live()) return;
        if (!available(true)) return stopVoice();
        if (!started && synth.speaking) start();
        if (started && typeof synth.paused==='boolean') setPaused(synth.paused);
        if (paused || synth.speaking || synth.pending) silentAt=0;
        else if (!silentAt) silentAt=performance.now();
        else if (performance.now()-silentAt>(started?1600:5000)) failed('silent',chosen);
        if (!started && performance.now()-queuedAt>8000) failed('timeout',chosen);
      },220);
      try {
        // Mobile browsers can retain a paused queue after an OS interruption.
        // Keep the first speak call in the tap handler for user activation.
        if (synth.paused && !synth.pending && !synth.speaking) synth.resume();
        synth.speak(u);
      } catch (error) { failed(error.name,chosen); }
    }
    readLine(0);
  }

  function labelAnswer(reply, label) {
    const copy = reply.innerText || reply.textContent;
    const source = document.createElement('small');
    source.className = 'amr-answer-source';
    const title = document.createElement('span');
    title.textContent = label;
    source.append(title);
    reply.prepend(source);
    if (playbackAvailable && copy) {
      const listen = document.createElement('button');
      listen.type = 'button';
      listen.className = 'amr-read-answer';
      listen.textContent = 'Listen';
      listen.setAttribute('aria-pressed', 'false');
      listen.addEventListener('click', () => readAnswer(listen, copy));
      source.append(listen);
      if (session?.waiting && available() && mode==='ask') {
        session.waiting=false;
        readAnswer(listen,copy,session);
      }
      return listen;
    }
  }

  function updateUnread() {
    for (const badge of badges) {
      badge.hidden = unread === 0;
      badge.textContent = unread > 9 ? '9+' : String(unread);
    }
    unreadStatus.textContent = unread ? unread + (unread === 1 ? ' unread notification' : ' unread notifications') + ' from Amr.' : '';
  }

  function clearBadge() {
    unread = 0;
    updateUnread();
  }

  const notice = document.createElement('button');
  notice.type = 'button';
  notice.className = 'mascot-notify-bubble';
  notice.hidden = true;
  notice.innerHTML = '<strong></strong><span></span>';
  notice.addEventListener('click', () => openPanel(companionTrigger()));
  document.body.appendChild(notice);
  let noticeTimer = 0;
  const queue = [];

  function hideNotice() {
    clearTimeout(noticeTimer);
    queue.length = 0;
    notice.hidden = true;
  }
  function pauseNotices() {
    if(window.AmrInterruptions?.paused() || window.AmrLife?.cautious?.()) {
      hideNotice();
      clearBadge();
      return true;
    }
    return false;
  }
  window.addEventListener('amr-mode-change',pauseNotices);
  const chapterView=document.getElementById('chapter-detail');
  if (settings) new MutationObserver(pauseNotices).observe(settings,{attributes:true,attributeFilter:['aria-expanded']});
  if (chapterView) new MutationObserver(pauseNotices).observe(chapterView,
    {attributes:true, attributeFilter:['style','hidden','class','x-cloak']});
  window.addEventListener('amr-pose-change',pauseNotices);
  document.addEventListener('focusin',pauseNotices);
  document.addEventListener('visibilitychange',pauseNotices);
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',pauseNotices);

  function showNextNotice() {
    const item = queue.shift();
    if (!item || panel.open || pauseNotices()) { notice.hidden = true; return; }
    notice.querySelector('strong').textContent = item.title || 'From Amr';
    notice.querySelector('span').textContent = item.message || '';
    notice.hidden = false;
    noticeTimer = setTimeout(showNextNotice, item.big ? 4200 : item.subtle ? 2200 : 3000);
  }

  function notify(item) {
    if (!item || item.operational || !animatedChat() || pauseNotices() || window.AmrToolActivity?.lastOutcome()) return;
    if (window.AmrBehavior?.decide('notice','milestone',3000).allowed===false) return;
    const follow = atEnd();
    const note = appendMessage('bot', [item.title, item.message].filter(Boolean).join(' · '), false);
    note.classList.add('mascot-update');
    // A single optional milestone notice is sufficient.
    if (panel.open) { updateScroll(follow); return; }
    unread++;
    updateUnread();
    queue.push(item);
    if (queue.length > 3) queue.shift();
    if (notice.hidden) showNextNotice();
  }

  window.bookMascot = {
    open: openPanel,
    isAvailable: () => !document.hidden && !document.body.classList.contains('zen-mode') && (panel.open || Boolean(companionTrigger())),
    notify,
    clearBadge
  };
  window._openMascot = () => openPanel(companionTrigger());
  window.TermCmds = window.TermCmds || {};
  window.TermCmds.mascot = () => { openPanel(companionTrigger()); return 'Opening Ask Amr…'; };

  function renderText(text) {
    if (!text) return '';
    var escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    // Code blocks: ```lang\ncode\n``` → <pre><code>
    escaped = escaped.replace(/```(\w*)\n?([\s\S]*?)```/g, function(_, lang, code) {
      return '<pre><code' + (lang ? ' class="language-' + lang + '"' : '') + '>' + code.trim() + '</code></pre>';
    });

    // Inline code: `code` → <code>
    escaped = escaped.replace(/`([^`\n]+?)`/g, '<code>$1</code>');

    // Bold: **text** → <strong>
    escaped = escaped.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

    // Italic: *text* → <em>. 5 * 3 * 2 and 5*3*2 stay multiplications.
    escaped = escaped.replace(/(?<![*\w])\*(?!\s)([^*\n]+?)(?<!\s)\*(?![*\w])/g, '<em>$1</em>');

    // Links: [text](url) → <a>. Only allow safe schemes (block javascript:/data:
    // /vbscript:) and neutralise quotes so a model-supplied url can't break out of
    // the href attribute. Text is already HTML-escaped above, so &<> are safe here.
    escaped = escaped.replace(/\[([^\]]+?)\]\(([^)]+?)\)/g, function (_m, label, url) {
      var u = String(url).trim();
      var safe = /^(https?:|mailto:|#|\/)/i.test(u) ? u.replace(/"/g, '%22') : '#';
      return '<a href="' + safe + '" target="_blank" rel="noopener">' + label + '</a>';
    });

    // Unordered lists: lines starting with - or *
    escaped = escaped.replace(/(?:^|\n)((?:[-*] .+\n?)+)/g, function(_, block) {
      var items = block.trim().split('\n').map(function(line) {
        return '<li>' + line.replace(/^[-*] /, '') + '</li>';
      }).join('');
      return '<ul>' + items + '</ul>';
    });

    // Ordered lists: lines starting with 1. 2. etc. Blank lines split a list, so
    // each part continues from its own first number.
    escaped = escaped.replace(/(?:^|\n)((?:\d+\. .+\n?)+)/g, function(_, block) {
      var items = block.trim().split('\n').map(function(line) {
        return '<li>' + line.replace(/^\d+\. /, '') + '</li>';
      }).join('');
      return '<ol start="' + parseInt(block, 10) + '">' + items + '</ol>';
    });

    // Line breaks (but not inside pre blocks)
    escaped = escaped.replace(/(<pre><code[\s\S]*?<\/code><\/pre>)|(\n)/g, function(match, preBlock, newline) {
      if (preBlock) return preBlock;
      return '<br>';
    });

    return escaped;
  }
})();
