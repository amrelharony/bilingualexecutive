// Amr's responsive chat and notification UI. Character artwork and poses live in companion-sprites.js.
(function () {
  'use strict';

  const chat = window._BookChat;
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
        <div class="amr-chat-mark"><i class="fa-solid fa-book-open" aria-hidden="true"></i></div>
        <button type="button" class="amr-chat-back" aria-label="Back to conversation" hidden><i class="fa-solid fa-arrow-left" aria-hidden="true"></i></button>
        <div class="amr-chat-heading"><h2 id="amr-chat-title">Ask Amr</h2><p class="amr-chat-subtitle">The Bilingual Executive</p></div>
        <button type="button" class="amr-chat-find" aria-label="Find a tool" title="Find a tool" hidden><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></button>
        <button type="button" class="mascot-close-btn" aria-label="Close chat" title="Close chat" autofocus><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
      </header>
      <div class="mascot-chat">
        <div class="amr-chat-welcome">
          <div><h3>What are you working on?</h3><p></p></div>
          <button type="button" class="amr-chat-avatar" aria-label="Wave to Amr" title="Wave to Amr"><span aria-hidden="true">A</span></button>
        </div>
        <div class="amr-chat-thread" role="log" aria-label="Conversation with Amr" aria-live="polite" aria-relevant="additions"></div>
        <aside class="amr-chat-result" aria-label="Tool result" hidden><strong>Your latest result</strong><p></p><small hidden></small></aside>
        <div class="mascot-prompts"></div>
      </div>
      <section class="amr-tool-finder" aria-label="Search the book toolkit" hidden>
        <label class="amr-tool-query"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><input type="search" autocomplete="off" enterkeyhint="search" placeholder="Search by tool or task" aria-label="Search by tool or task" aria-controls="amr-tool-matches"></label>
        <p class="amr-tool-count" role="status"></p>
        <div class="amr-tool-matches" id="amr-tool-matches"></div>
      </section>
      <form class="mascot-input-wrap">
        <div class="amr-chat-field">
          <textarea class="mascot-input" rows="1" placeholder="Ask Amr a question…" aria-label="Question for Amr" maxlength="500" enterkeyhint="send"></textarea>
          <button type="button" class="mascot-voice-btn" hidden aria-label="Dictate a question" title="Dictate a question" aria-pressed="false"><i class="fa-solid fa-microphone" aria-hidden="true"></i></button>
          <button type="submit" class="mascot-send" aria-label="Send question" title="Send question" disabled><i class="fa-solid fa-arrow-up" aria-hidden="true"></i></button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(panel);
  const log = panel.querySelector('.mascot-chat');
  const thread = panel.querySelector('.amr-chat-thread');
  const welcome = panel.querySelector('.amr-chat-welcome');
  const mark = panel.querySelector('.amr-chat-mark');
  const resultCard = panel.querySelector('.amr-chat-result');
  const heading = panel.querySelector('#amr-chat-title');
  const subtitle = panel.querySelector('.amr-chat-subtitle');
  const prompts = panel.querySelector('.mascot-prompts');
  const finder = panel.querySelector('.amr-tool-finder');
  const finderQuery = finder.querySelector('input');
  const find = panel.querySelector('.amr-chat-find');
  const back = panel.querySelector('.amr-chat-back');
  const input = panel.querySelector('.mascot-input');
  const send = panel.querySelector('.mascot-send');
  const close = panel.querySelector('.mascot-close-btn');
  const form = panel.querySelector('form');
  const portrait = panel.querySelector('.amr-chat-avatar');
  const sprite = document.createElement('span');
  sprite.className = 'amr-sprite';
  sprite.setAttribute('aria-hidden', 'true');
  function paintPortrait(state) {
    if (!panel.open || !state) return;
    portrait.title = state.caption ? state.caption + ' · Wave to Amr' : 'Wave to Amr';
    window.AmrArt?.paint(sprite, state.pose, () => {
      if (sprite.parentNode !== portrait) portrait.replaceChildren(sprite);
    }, state.activity);
  }
  window.addEventListener('amr-pose-change', event => paintPortrait(event.detail));
  portrait.addEventListener('click', () => window.AmrPose?.react('wave'));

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
  const changeQuestion = 'What changed?';
  const nextQuestion = 'What should I try next?';
  const savedQuestion = 'Show saved result';
  const savedDate = new Intl.DateTimeFormat(undefined, {year:'numeric', month:'short', day:'numeric', hour:'numeric', minute:'2-digit'});

  function playCue(frequency) {
    const audio = window._spatialAudio;
    if (audio?.isEnabled()) window._sono?.chime(frequency, 0.12, 0.045, audio.panFromElement(portrait));
  }

  function updateViewport() {
    const viewport = window.visualViewport;
    if (!viewport || !panel.open) return;
    panel.style.setProperty('--amr-viewport-height', viewport.height + 'px');
    panel.style.setProperty('--amr-viewport-bottom', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px');
  }

  function openPanel(invoker) {
    if (panel.open) return;
    returnFocus = visible(invoker) ? invoker : companionTrigger();
    const showLatest = unread > 0;
    clearBadge();
    hideNotice();
    const changedContext = refreshContext();
    panel.showModal();
    panel.classList.add('open');
    if (context.outcome) {
      beginConversation();
      thread.append(resultCard);
      initialPrompts();
      paintPortrait({pose:'tool-result', caption:context.outcome.caption, activity:context.outcome});
    } else {
      paintPortrait(window.AmrPose?.current);
    }
    updateViewport();
    updateSend();
    if (showLatest || context.outcome || (conversation && changedContext)) updateScroll(true);
    if (!context.outcome) window.AmrPose?.react('wave');
    playCue(460);
    if (window.matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
    else close.focus({ preventScroll: true });
  }
  close.addEventListener('click', () => panel.close());
  panel.addEventListener('cancel', event => {
    if (!finder.hidden) { event.preventDefault(); showFinder(false, true); }
  });
  panel.addEventListener('click', event => { if (event.target === panel) panel.close(); });
  panel.addEventListener('close', () => {
    panel.classList.remove('open');
    context.recalling = false;
    recognition?.abort();
    if (!finder.hidden) showFinder(false, false);
    // The page character is hidden while a dialog is open. Let its layout update before restoring focus.
    const invoker = returnFocus;
    requestAnimationFrame(() => {
      const focused = document.activeElement;
      const needsFocus = !focused || focused === document.body || focused === invoker || panel.contains(focused);
      if (needsFocus && !panel.open && !document.querySelector('dialog[open]')) (visible(invoker) ? invoker : companionTrigger())?.focus({ preventScroll: true });
    });
  });
  window.visualViewport?.addEventListener('resize', updateViewport);
  window.visualViewport?.addEventListener('scroll', updateViewport);

  function appendMessage(speaker, text, toolTurn = Boolean(context.tool)) {
    const message = document.createElement('div');
    message.className = 'mascot-msg mascot-msg-' + speaker;
    message.setAttribute('aria-label', speaker === 'user' ? 'You' : 'Amr');
    if (toolTurn) message.dataset.amrToolTurn = '';
    message.textContent = text;
    thread.appendChild(message);
    return message;
  }

  function updateSend() {
    const draft = input.value.trim();
    send.disabled = !draft || (!resultAnswer(draft) && (streaming || Date.now() - lastSubmit < 1500));
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 108) + 'px';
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
    const scope = JSON.stringify([tool?.id, chapter?.id, outcome?.taskKey, memoryScope]);
    const key = JSON.stringify([scope, outcome?.caption, outcome?.comparison?.summary, outcome?.nextStep,
      outcome?.repeated, outcome?.historical, outcome?.savedAt, outcome?.recallScope, outcome?.persisted, saved?.taskKey]);
    const changed = context.key !== key;
    const sameScope = context.scope === scope;
    if (!sameScope && context.tool) thread.querySelectorAll('[data-amr-tool-turn]').forEach(message => message.remove());
    const history = sameScope ? context.history : [];
    context = { key, scope, history, tool, chapter, outcome, saved, recalling };
    subtitle.textContent = tool?.label || chapter?.title || 'The Bilingual Executive';
    welcome.querySelector('p').textContent = tool ? 'Talk through ' + tool.label + ' with me.' :
      chapter ? 'Let’s unpack chapter ' + chapter.id + ' together.' : 'Ask about a chapter, a framework or a tool.';
    panel.classList.toggle('amr-discussing-result', Boolean(outcome));
    resultCard.hidden = !outcome;
    if (outcome) {
      let label = outcome.preview ? (outcome.example ? 'Example result' : 'Preview result') : 'Your latest result';
      if (outcome.historical) label = outcome.recallScope === 'tool' ? 'Last saved in this tool' : 'Saved result for this task';
      if (outcome.historical && outcome.persisted === false) label = 'Earlier result from this visit';
      resultCard.querySelector('strong').textContent = label;
      resultCard.querySelector('p').textContent = outcome.caption;
      const info = resultCard.querySelector('small');
      const when = outcome.historical ? outcome.savedAt : outcome.previousAt;
      info.textContent = outcome.preview ? 'Excluded from history and sync. Confirm the inputs to use this as your baseline.' :
        outcome.persisted === false ? 'Available for this visit. Browser storage is unavailable.' :
        when ? (outcome.historical ? 'Completed ' : 'Compared with ') + savedDate.format(when) : '';
      const sync = window.AmrMemorySync?.state();
      if (!outcome.preview && sync?.linked && (sync.phase === 'pending' || sync.phase === 'error')) {
        info.textContent = [info.textContent, 'Waiting to sync with your other devices.'].filter(Boolean).join(' · ');
      }
      info.hidden = !info.textContent;
      if (changed || !thread.contains(resultCard)) thread.append(resultCard);
    } else resultCard.remove();
    if (changed) initialPrompts();
    return changed;
  }
  function syncOpenContext() {
    if (!panel.open) return;
    const follow = atEnd();
    if (refreshContext() && context.outcome) beginConversation();
    updateScroll(follow);
  }
  window.addEventListener('amr-result-memory-change', () => {
    if (window.AmrToolActivity?.lastOutcome()) {
      clearBadge();
      hideNotice();
    }
    syncOpenContext();
  });
  window.addEventListener('hashchange', () => requestAnimationFrame(syncOpenContext));
  window.addEventListener('amr-sync-state', syncOpenContext);
  window.addEventListener('amr-sync-scope-change', () => {
    memoryScope++;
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
    if (outcome) {
      if (outcome.comparison?.summary || outcome.repeated) ask(changeQuestion, changeQuestion, 'arrow-right-arrow-left');
      else ask('Explain this result', 'Explain this result', 'circle-info');
      ask(nextQuestion, nextQuestion, 'arrow-right');
      return;
    }
    if (saved) ask(saved.persisted === false ? 'Show last result' : savedQuestion, savedQuestion, 'clock-rotate-left');
    if (tool) ask('Connect this tool to the book', 'Which book idea can I apply in ' + tool.label + '?', 'book-open');
    else if (chapter) ask('Explain this chapter', 'What should I take away from chapter ' + chapter.id + ', “' + chapter.title + '”?', 'book-open');
    else ask('Summarize the book', chat.TOPICS[0], 'book-open');
    ask('Explore a framework', 'What are the book’s key frameworks?', 'layer-group');
    if (!conversation) action('Find a tool for my task', 'magnifying-glass', event => showFinder(true, true, event.currentTarget));
  }

  function showPrompts(questions) {
    prompts.replaceChildren();
    for (const question of questions.slice(0, 2)) ask(question, question, 'comment');
  }

  function beginConversation() {
    if (conversation) return;
    conversation = true;
    panel.classList.add('amr-has-conversation');
    mark.replaceChildren(portrait);
    welcome.hidden = true;
    find.hidden = false;
  }

  function renderMatches() {
    const view = window.Alpine?.$data(appShell);
    const query = finderQuery.value.trim().toLocaleLowerCase();
    const matches = [];
    for (const [group, tools] of Object.entries(view?.tools || {})) {
      for (const tool of tools) {
        const score = window.ToolSearch.rank(tool, group === 'academy' ? 'Learning tools' : group, query);
        if (score >= 0) matches.push({tool, group, rank:-score});
      }
    }
    const recent = Array.isArray(view?.recentToolIds) ? view.recentToolIds : [];
    const picks = [...recent, 'mysteryshop', 'expgap', 'translator', 'glossary'];
    const results = finder.querySelector('.amr-tool-matches');
    const count = finder.querySelector('.amr-tool-count');
    results.replaceChildren();
    if (query) matches.sort((a,b) => a.rank - b.rank || a.tool.label.localeCompare(b.tool.label));
    const rows = query ? matches : [...new Set(picks)].map(id => matches.find(row => row.tool.id === id)).filter(Boolean).slice(0, 5);
    if (query) count.textContent = matches.length ? matches.length + (matches.length === 1 ? ' matching tool' : ' matching tools') : 'No matching tools. Try another word.';
    else count.textContent = rows.length ? 'Tools to explore' : 'Loading the toolkit…';
    for (const {tool, group} of rows) {
      const link = document.createElement('a');
      link.href = '#tool/' + encodeURIComponent(tool.id);
      link.innerHTML = '<span></span><small></small><i class="fa-solid fa-arrow-right" aria-hidden="true"></i>';
      link.firstElementChild.textContent = tool.label;
      link.querySelector('small').textContent = group.charAt(0).toUpperCase() + group.slice(1) + ((tool.vip || group === 'sims') && !view.isVipMode ? ' · VIP' : '');
      link.addEventListener('click', event => {
        if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) panel.close();
      });
      results.appendChild(link);
    }
    finder.scrollTop = 0;
  }

  function showFinder(open, focus, source) {
    panel.classList.toggle('amr-finding', open);
    log.hidden = form.hidden = open;
    finder.hidden = !open;
    back.hidden = !open;
    mark.hidden = open;
    find.hidden = open || !conversation;
    heading.textContent = open ? 'Find a tool' : 'Ask Amr';
    if (open) {
      finderTrigger = source;
      finderQuery.value = '';
      renderMatches();
      if (focus) finderQuery.focus({preventScroll:true});
    } else {
      updateSend();
      if (focus) (finderTrigger?.isConnected && !finderTrigger.hidden ? finderTrigger : close).focus({preventScroll:true});
    }
  }
  find.addEventListener('click', () => showFinder(true, true, find));
  back.addEventListener('click', () => showFinder(false, true));
  finderQuery.addEventListener('input', renderMatches);
  finderQuery.addEventListener('keydown', event => {
    if (event.isComposing || !['ArrowDown', 'Enter'].includes(event.key)) return;
    const links = finder.querySelectorAll('.amr-tool-matches a');
    if (!links.length) return;
    event.preventDefault();
    if (event.key === 'Enter' && links.length === 1) links[0].click();
    else links[0].focus();
  });
  document.addEventListener('alpine:initialized', () => {
    if (!finder.hidden) renderMatches();
  }, { once: true });
  finder.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) {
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
    const words = question.toLowerCase().replace(/[?.!]+$/, '').trim();
    if (words === 'explain this result') return 'explain';
    if (/^(show (my |the )?(last |saved )result|what was my last result)( for this task)?$/.test(words)) return 'recall';
    if (/^(what changed|how did (my|this) result change)( since (last time|(my |the )?last run))?$/.test(words) ||
        /^(compare (my|the) results|how does this compare to (last time|my last run))$/.test(words)) return 'change';
    if (/^(what should i (try|do) next|what next|next steps?)$/.test(words)) return 'next';
    return '';
  }

  function resultAnswer(question) {
    const {tool, outcome} = context;
    const intent = tool && resultIntent(question);
    if (!intent) return '';
    if (!outcome) return 'Complete a run in ' + tool.label + ' to discuss its result.';
    if (outcome.preview && intent === 'change') return 'This is a preview. Confirm the values and run again to compare with a saved result.';
    if (intent === 'explain') {
      const guide = document.querySelector('[x-show="currentTab === \'' + CSS.escape(tool.id) + '\'"]')
        ?.querySelector('.radar-result-note, .forge-results .forge-field-guide');
      const copy = guide?.innerText?.replace(/^Reading your result\s*/i, '').trim() || outcome.nextStep;
      return (outcome.preview ? 'Preview only. ' : '') + outcome.caption + '. ' + (copy || 'Review the inputs that contributed to this result.');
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

  function submitQuestion(value, focusReply = false, clearDraft = true) {
    const question = value.trim().slice(0, 500);
    if (!question) return;
    refreshContext(Boolean(resultIntent(question)));
    const answer = resultAnswer(question);
    if (!answer && (streaming || Date.now() - lastSubmit < 1500)) return;
    const submittedContext = context.key;
    beginConversation();
    showPrompts([]);
    recognition?.abort();
    appendMessage('user', question);
    if (clearDraft) input.value = '';
    window.Alpine?.store('haptics')?.fire('tap');
    if (answer) {
      const reply = appendMessage('bot', answer);
      const source = document.createElement('small');
      source.className = 'amr-answer-source';
      source.textContent = context.tool.label;
      reply.prepend(source);
      initialPrompts();
      if (focusReply) { reply.tabIndex = -1; reply.focus({preventScroll:true}); }
      revealReply(reply, true);
      updateSend();
      return;
    }
    if (question.toLowerCase() === 'dance') {
      appendMessage('bot', 'Here’s my celebration dance!');
      window.AmrPose?.react('cheer', 'Dancing with you.');
      updateScroll(true);
      updateSend();
      return;
    }
    lastSubmit = Date.now();
    streaming = true;
    updateSend();
    window.AmrPose?.setThinking(true);
    const reply = appendMessage('bot', 'Amr is thinking…');
    reply.setAttribute('aria-busy', 'true');
    if (focusReply) { reply.tabIndex = -1; reply.focus({ preventScroll: true }); }
    updateScroll(true);

    function finish() {
      streaming = false;
      reply.removeAttribute('aria-busy');
      window.AmrPose?.setThinking(false);
      updateSend();
      clearTimeout(promptTimer);
      promptTimer = setTimeout(() => {
        updateSend();
        prompts?.querySelectorAll('button').forEach(button => { button.disabled = false; });
      }, Math.max(0, 1500 - (Date.now() - lastSubmit)));
    }

    const { tool, chapter, outcome } = context;
    const readingContext = tool ? 'Current tool: ' + tool.label + '. ' + (tool.desc || '') :
      chapter ? 'Current chapter: ' + chapter.id + ', ' + chapter.title : '';
    const facts = [readingContext];
    if (outcome && outcome.recallScope !== 'tool') {
      facts.push((outcome.historical ? 'Previously saved result for this task. Current inputs have not been submitted: ' : 'Latest completed result: ') + outcome.caption);
      if (outcome.comparison?.summary) facts.push('Change from the previous comparable run: ' + outcome.comparison.summary);
      if (outcome.nextStep) facts.push('Next step from the tool: ' + outcome.nextStep);
    }
    chat.streamChat(question, text => {
      if (!reply.isConnected) return;
      const follow = atEnd();
      reply.textContent = text;
      revealReply(reply, follow);
    }, (answer, result, info) => {
      const follow = atEnd();
      // Only the bundled book entries include trusted HTML. Remote answers are escaped before formatting.
      reply.innerHTML = info.source === 'kb' ? answer : renderText(answer);
      if (info.source === 'kb') {
        const source = document.createElement('small');
        source.className = 'amr-answer-source';
        source.textContent = 'Amr · Built-in book guide';
        reply.prepend(source);
      }
      if (submittedContext !== context.key || context.outcome) initialPrompts();
      else showPrompts(chat.getFollowUps(result.matches.map(match => match.entry.cat)).filter(item => item !== question));
      if (!context.outcome && Date.now() - lastSubmit < 1500) prompts.querySelectorAll('button').forEach(button => { button.disabled = true; });
      finish();
      if (reply.isConnected && submittedContext === context.key) {
        revealReply(reply, follow);
        if (panel.open) playCue(620);
      }
    }, error => {
      const follow = atEnd();
      reply.textContent = error?.message === 'rate_limited'
        ? 'The chat limit has been reached. Please try again later.'
        : 'Amr couldn’t finish that answer. Please try your question again.';
      if (submittedContext !== context.key || context.outcome) initialPrompts();
      if (submittedContext === context.key) action('Edit my question', 'pen', () => {
        if (!input.value.trim()) input.value = question;
        updateSend();
        input.focus();
      });
      finish();
      updateScroll(follow);
    }, facts.filter(Boolean).join('\n'), tool ? context.history : undefined);
  }

  input.addEventListener('input', updateSend);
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
  if (Speech && policy?.allowsFeature?.('microphone') !== false) {
    voiceButton.hidden = false;
    voiceButton.addEventListener('click', () => {
      if (voiceButton.getAttribute('aria-pressed') === 'true') { recognition?.stop(); return; }
      if (!recognition) {
        recognition = new Speech();
        recognition.interimResults = true;
        recognition.lang = 'en-US';
        recognition.onresult = event => {
          input.value = Array.from(event.results, result => result[0].transcript).join(' ').slice(0, 500);
          updateSend();
        };
        recognition.onend = recognition.onerror = () => { voiceButton.setAttribute('aria-pressed', 'false'); };
      }
      try {
        recognition.start();
        voiceButton.setAttribute('aria-pressed', 'true');
      } catch (_) { voiceButton.setAttribute('aria-pressed', 'false'); }
    });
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

  function showNextNotice() {
    const item = queue.shift();
    if (!item || panel.open) { notice.hidden = true; return; }
    notice.querySelector('strong').textContent = item.title || 'From Amr';
    notice.querySelector('span').textContent = item.message || '';
    notice.hidden = false;
    noticeTimer = setTimeout(showNextNotice, item.big ? 4200 : item.subtle ? 2200 : 3000);
  }

  function notify(item) {
    if (!item) return;
    const follow = atEnd();
    const note = appendMessage('bot', [item.title, item.message].filter(Boolean).join(' · '), false);
    note.classList.add('mascot-update');
    // Keep milestones for the general conversation without interrupting a tool result.
    if (window.AmrToolActivity?.lastOutcome()) return;
    window.AmrPose?.react('cheer');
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

    // Italic: *text* → <em>
    escaped = escaped.replace(/(?<!\*)\*([^*\n]+?)\*(?!\*)/g, '<em>$1</em>');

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

    // Ordered lists: lines starting with 1. 2. etc
    escaped = escaped.replace(/(?:^|\n)((?:\d+\. .+\n?)+)/g, function(_, block) {
      var items = block.trim().split('\n').map(function(line) {
        return '<li>' + line.replace(/^\d+\. /, '') + '</li>';
      }).join('');
      return '<ol>' + items + '</ol>';
    });

    // Line breaks (but not inside pre blocks)
    escaped = escaped.replace(/(<pre><code[\s\S]*?<\/code><\/pre>)|(\n)/g, function(match, preBlock, newline) {
      if (preBlock) return preBlock;
      return '<br>';
    });

    return escaped;
  }
})();
