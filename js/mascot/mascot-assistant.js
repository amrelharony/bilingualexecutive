// Amr's responsive chat and notification UI. Character artwork and poses live in companion-sprites.js.
(function () {
  'use strict';

  const chat = window._BookChat;
  const homeSlot = document.getElementById('companion-assistant-slot');
  if (!homeSlot || !chat || window.bookMascot) return;

  const title = 'Ask Amr about the book';
  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.className = 'mascot-float';
  launcher.title = title;
  launcher.setAttribute('aria-label', title);
  launcher.setAttribute('aria-haspopup', 'dialog');
  launcher.setAttribute('aria-expanded', 'false');
  launcher.setAttribute('aria-controls', 'amr-chat');
  launcher.innerHTML =
    '<span class="mascot-launcher-avatar" aria-hidden="true"><span class="mascot-avatar-fallback">A</span></span>' +
    '<span class="mascot-float-label" aria-hidden="true">Ask<span class="mascot-launcher-name"> Amr</span></span>' +
    '<span class="mascot-notify-badge" aria-hidden="true" hidden></span>';

  const toolSlot = document.getElementById('tool-assistant-slot');
  const appShell = document.querySelector('.app-shell');
  function placeLauncher() {
    const target = appShell?.dataset.toolOpen === 'true' && toolSlot ? toolSlot : homeSlot;
    if (launcher.parentElement !== target) target.appendChild(launcher);
  }
  placeLauncher();
  if (appShell) new MutationObserver(placeLauncher).observe(appShell, { attributes: true, attributeFilter: ['data-tool-open'] });

  const panel = document.createElement('dialog');
  panel.id = 'amr-chat';
  panel.className = 'mascot-panel';
  panel.setAttribute('aria-labelledby', 'amr-chat-title');
  panel.innerHTML =
    '<div class="mascot-panel-inner">' +
      '<header class="mascot-header">' +
        '<button type="button" class="mascot-header-avatar" aria-label="Wave to Amr" title="Wave to Amr"><span class="mascot-avatar-fallback">A</span></button>' +
        '<div class="mascot-header-info"><h2 class="mascot-header-title" id="amr-chat-title">Ask Amr</h2>' +
        '<p class="mascot-header-sub">Your book companion</p></div>' +
        '<button type="button" class="mascot-close-btn" aria-label="Close chat" autofocus><span aria-hidden="true">&times;</span></button>' +
      '</header>' +
      '<div class="mascot-chat" role="log" aria-label="Conversation with Amr" aria-live="polite" aria-relevant="additions"></div>' +
      '<form class="mascot-input-wrap">' +
        '<button type="button" class="mascot-voice-btn" hidden aria-label="Dictate a question" title="Dictate a question" aria-pressed="false"><i class="fa-solid fa-microphone" aria-hidden="true"></i></button>' +
        '<input class="mascot-input" type="text" placeholder="Ask about the book…" aria-label="Question for Amr" autocomplete="off" maxlength="500" enterkeyhint="send">' +
        '<button type="submit" class="mascot-send" aria-label="Send question" title="Send question" disabled><i class="fa-solid fa-arrow-up" aria-hidden="true"></i></button>' +
      '</form>' +
    '</div>';
  document.body.appendChild(panel);
  const log = panel.querySelector('.mascot-chat');
  const input = panel.querySelector('.mascot-input');
  const send = panel.querySelector('.mascot-send');
  const close = panel.querySelector('.mascot-close-btn');
  const form = panel.querySelector('form');
  const badge = launcher.querySelector('.mascot-notify-badge');
  const sprites = window.CompanionSprites?.mount({
    launcher,
    avatar: launcher.querySelector('.mascot-launcher-avatar'),
    panelAvatar: panel.querySelector('.mascot-header-avatar'),
    caption: panel.querySelector('.mascot-header-sub')
  });

  let returnFocus = null;
  let recognition = null;
  let streaming = false;
  let prompts = null;
  let lastStarter;
  let unread = 0;
  let lastSubmit = 0;
  let promptTimer = 0;

  function playCue(frequency) {
    const audio = window._spatialAudio;
    if (audio?.isEnabled()) window._sono?.chime(frequency, 0.12, 0.045, audio.panFromElement(launcher));
  }

  function updateViewport() {
    const viewport = window.visualViewport;
    if (!viewport || !panel.open) return;
    panel.style.setProperty('--amr-viewport-height', viewport.height + 'px');
    panel.style.setProperty('--amr-viewport-bottom', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px');
  }

  function openPanel(invoker) {
    if (panel.open) return;
    returnFocus = invoker?.getClientRects().length ? invoker : document.querySelector('.app-options-toggle');
    const showLatest = unread > 0;
    clearBadge();
    hideNotice();
    const changedContext = refreshStarters();
    panel.showModal();
    panel.classList.add('open');
    launcher.setAttribute('aria-expanded', 'true');
    updateViewport();
    updateScroll(showLatest || changedContext);
    sprites?.react('wave');
    playCue(460);
    if (window.matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
    else close.focus({ preventScroll: true });
  }
  launcher.addEventListener('click', () => openPanel(launcher));
  close.addEventListener('click', () => panel.close());
  panel.addEventListener('click', event => { if (event.target === panel) panel.close(); });
  panel.addEventListener('close', () => {
    panel.classList.remove('open');
    launcher.setAttribute('aria-expanded', 'false');
    recognition?.abort();
    const target = returnFocus?.getClientRects().length ? returnFocus : document.querySelector('.app-options-toggle');
    target?.focus({ preventScroll: true });
  });
  window.visualViewport?.addEventListener('resize', updateViewport);
  window.visualViewport?.addEventListener('scroll', updateViewport);

  function appendMessage(speaker, text) {
    const message = document.createElement('div');
    message.className = 'mascot-msg mascot-msg-' + speaker;
    message.setAttribute('aria-label', speaker === 'user' ? 'You' : 'Amr');
    message.textContent = text;
    log.appendChild(message);
    return message;
  }

  function updateSend() {
    send.disabled = streaming || !input.value.trim() || Date.now() - lastSubmit < 1500;
  }

  function refreshStarters() {
    if (streaming) return;
    const view = appShell && window.Alpine?.$data(appShell);
    let question = null;
    let context = '';
    if (view?.viewMode === 'tools' && view.currentTool) {
      const tool = view.currentTool;
      question = 'Which book idea can I apply in ' + tool.label + '?';
      context = tool.desc || '';
    } else if (view?.viewMode === 'academy' && view.activeChapter) {
      const chapter = view.activeChapter;
      question = 'What should I take away from chapter ' + chapter.id + ', “' + chapter.title + '”?';
    }
    if (question === lastStarter) return;
    lastStarter = question;
    showPrompts(question ? [question, chat.TOPICS[0]] : [chat.TOPICS[0], 'Key frameworks'], context);
    return true;
  }

  function showPrompts(questions, firstContext = '') {
    prompts?.remove();
    prompts = null;
    if (!questions.length) return;
    prompts = document.createElement('div');
    prompts.className = 'mascot-prompts';
    for (const [index, question] of questions.slice(0, 2).entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = question;
      button.addEventListener('click', event => submitQuestion(question, event.detail === 0, index === 0 ? firstContext : ''));
      prompts.appendChild(button);
    }
    log.appendChild(prompts);
  }

  function updateScroll(wasAtEnd) {
    if (wasAtEnd) log.scrollTop = log.scrollHeight;
  }
  function atEnd() { return log.scrollHeight - log.scrollTop - log.clientHeight < 64; }
  function revealReply(reply, follow) {
    if (!follow) return;
    const start = reply.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop - 10;
    log.scrollTop = Math.min(log.scrollHeight - log.clientHeight, start);
  }

  function submitQuestion(value, focusReply = false, toolDescription = '') {
    const question = value.trim().slice(0, 500);
    if (!question || streaming || Date.now() - lastSubmit < 1500) return;
    showPrompts([]);
    recognition?.abort();
    appendMessage('user', question);
    input.value = '';
    window.Alpine?.store('haptics')?.fire('tap');
    if (question.toLowerCase() === 'dance') {
      appendMessage('bot', 'Here’s my celebration dance!');
      sprites?.react('cheer', 'Dancing with you.');
      updateScroll(true);
      updateSend();
      return;
    }
    lastSubmit = Date.now();
    streaming = true;
    updateSend();
    sprites?.setThinking(true);
    const reply = appendMessage('bot', 'Amr is thinking…');
    reply.setAttribute('aria-busy', 'true');
    if (focusReply) { reply.tabIndex = -1; reply.focus({ preventScroll: true }); }
    updateScroll(true);

    function finish() {
      streaming = false;
      reply.removeAttribute('aria-busy');
      sprites?.setThinking(false);
      if (panel.open) refreshStarters();
      updateSend();
      clearTimeout(promptTimer);
      promptTimer = setTimeout(() => {
        updateSend();
        prompts?.querySelectorAll('button').forEach(button => { button.disabled = false; });
      }, Math.max(0, 1500 - (Date.now() - lastSubmit)));
    }

    const bookQuery = toolDescription ? question + '\nThe tool’s description is “' + toolDescription + '”' : question;
    chat.streamChat(bookQuery, text => {
      const follow = atEnd();
      reply.textContent = text;
      revealReply(reply, follow);
    }, (answer, result, info) => {
      const follow = atEnd();
      // Only the bundled book entries include trusted HTML. Remote answers are escaped before formatting.
      reply.innerHTML = info.source === 'kb' ? answer : renderText(answer);
      showPrompts(chat.getFollowUps(result.matches.map(match => match.entry.cat)).filter(item => item !== question));
      if (Date.now() - lastSubmit < 1500) prompts?.querySelectorAll('button').forEach(button => { button.disabled = true; });
      finish();
      revealReply(reply, follow);
      if (panel.open) playCue(620);
    }, error => {
      const follow = atEnd();
      reply.textContent = error?.message === 'rate_limited'
        ? 'The chat limit has been reached. Please try again later.'
        : 'Amr couldn’t finish that answer. Please try your question again.';
      finish();
      updateScroll(follow);
    });
  }

  appendMessage('bot', 'Hi, I’m Amr. Which idea from The Bilingual Executive would you like to explore?');
  input.addEventListener('input', updateSend);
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

  function clearBadge() {
    unread = 0;
    badge.hidden = true;
    badge.classList.remove('show');
    launcher.setAttribute('aria-label', title);
  }

  const notice = document.createElement('button');
  notice.type = 'button';
  notice.className = 'mascot-notify-bubble';
  notice.hidden = true;
  notice.innerHTML = '<strong></strong><span></span>';
  notice.addEventListener('click', () => openPanel(launcher));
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
    const note = appendMessage('bot', [item.title, item.message].filter(Boolean).join(' · '));
    note.classList.add('mascot-update');
    sprites?.react('cheer');
    if (panel.open) { updateScroll(follow); return; }
    unread++;
    badge.hidden = false;
    badge.classList.add('show');
    badge.textContent = unread > 9 ? '9+' : String(unread);
    launcher.setAttribute('aria-label', title + ', ' + unread + (unread === 1 ? ' unread notification' : ' unread notifications'));
    queue.push(item);
    if (queue.length > 3) queue.shift();
    if (notice.hidden) showNextNotice();
  }

  window.bookMascot = {
    open: openPanel,
    isAvailable: () => !document.body.classList.contains('zen-mode') && (panel.open || launcher.getClientRects().length > 0),
    notify,
    clearBadge
  };
  window._openMascot = () => openPanel(launcher);
  window.TermCmds = window.TermCmds || {};
  window.TermCmds.mascot = () => { openPanel(launcher); return 'Opening Ask Amr…'; };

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
