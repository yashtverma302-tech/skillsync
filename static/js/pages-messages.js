/* SkillSync — Messages (polling-based realtime chat) */

const CHAT_POLL_MS = 2000;
const CONV_POLL_MS = 5500;

function chatIsMobile() { return window.innerWidth <= 860; }

function convItemHTML(c, activeId) {
  const o = c.other_user || {};
  const last = c.last_message;
  const preview = last
    ? `${last.is_mine ? '<span class="you">You: </span>' : ''}${esc(last.content)}`
    : '<span class="you">No messages yet</span>';
  return `<button class="conv-item ${c.id === activeId ? 'active' : ''}" type="button" data-conv-id="${c.id}">
    ${avatarHTML(o, 'md', { online: true })}
    <span class="conv-info">
      <span class="conv-name-row"><b>${esc(o.name || 'Student')}</b><span class="conv-time">${esc(shortMessageTime(c.updated_at || c.created_at))}</span></span>
      <span class="conv-last ${c.unread_count ? 'unread' : ''}">${preview}</span>
    </span>
    ${c.unread_count ? `<span class="unread-pill">${c.unread_count}</span>` : ''}
  </button>`;
}

function messagesLayoutHTML() {
  return `
  <div class="messages-layout glass" id="messages-layout">
    <aside class="conv-side">
      <div class="conv-side-head">
        <h2>${icon('message-square')} Messages</h2>
        <span class="count" id="conv-count">0</span>
      </div>
      <div class="conv-search">
        ${icon('search')}
        <input type="search" id="conv-search-input" placeholder="Search conversations…" aria-label="Search conversations" autocomplete="off">
      </div>
      <div class="conv-list" id="conv-list"></div>
    </aside>
    <section class="chat-panel" id="chat-panel"></section>
  </div>`;
}

function chatEmptyHTML() {
  return `<div class="chat-empty">
    <div class="chat-empty-icon">${icon('message-square')}</div>
    <h3>Select a conversation</h3>
    <p>Pick a chat from the list or start a new one from any profile or match.</p>
    <a class="btn btn-primary btn-sm" href="#/explore" style="margin-top:8px">${icon('compass')} Find students</a>
  </div>`;
}

async function showMessages(seq, convId) {
  mountShell('messages', pageLoader('Loading your conversations…'));
  try {
    const data = await api('/conversations');
    if (seq !== state.routeSeq) return;
    const m = state.messages;
    m.convs = data.conversations || [];
    m.messages = [];
    m.lastId = 0;
    m.other = null;
    m.search = '';
    updateUnreadFromConvs(m.convs);

    const requestedId = convId ? Number(convId) : null;
    let active = null;
    if (requestedId && m.convs.some((c) => c.id === requestedId)) active = requestedId;
    else if (!requestedId && m.convs.length && !chatIsMobile()) active = m.convs[0].id;
    m.activeId = active;

    $('#page-content')?.classList.add('page-messages');
    setPageContent(messagesLayoutHTML());
    bindMessagesPage();
    renderConvList();

    if (active) {
      await openConversation(active, { push: false });
    } else {
      renderEmptyChatPanel();
      if (requestedId) showToast('That conversation could not be found.', 'error');
    }
    startMessagePolling();
    window.scrollTo(0, 0);
  } catch (err) {
    if (seq === state.routeSeq) setPageContent(errorState(err.message));
  }
}

function bindMessagesPage() {
  $('#conv-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-conv-id]');
    if (!btn) return;
    openConversation(Number(btn.dataset.convId));
  });
  $('#conv-search-input')?.addEventListener('input', (e) => {
    state.messages.search = e.target.value.trim();
    renderConvList();
  });
}

function renderConvList() {
  const list = $('#conv-list');
  if (!list) return;
  const m = state.messages;
  const q = (m.search || '').toLowerCase();
  const countEl = $('#conv-count');
  if (countEl) countEl.textContent = m.convs.length;

  const filtered = m.convs.filter((c) => {
    if (!q) return true;
    const name = (c.other_user?.name || '').toLowerCase();
    const last = (c.last_message?.content || '').toLowerCase();
    return name.includes(q) || last.includes(q);
  });

  if (!filtered.length) {
    list.innerHTML = `<div class="conv-empty">${m.convs.length
      ? 'No conversations match your search.'
      : `No conversations yet.<br>Find a student and tap <b style="color:#cbd5f5">Message</b> to start chatting.<br><a class="btn btn-primary btn-sm" href="#/explore" style="margin-top:12px">${icon('compass')} Explore students</a>`}</div>`;
    return;
  }
  list.innerHTML = filtered.map((c) => convItemHTML(c, m.activeId)).join('');
}

function renderEmptyChatPanel() {
  const panel = $('#chat-panel');
  if (panel) panel.innerHTML = chatEmptyHTML();
  $('#messages-layout')?.classList.remove('chat-open');
}

function chatHeaderInfoHTML(other) {
  const o = other || {};
  return `<div class="chat-head-info">
    <h3>${esc(o.name || 'Student')}</h3>
    <div class="chat-presence"><span class="presence-dot ${o.online ? '' : 'offline'}"></span>${o.online ? 'Online now' : 'Offline'}</div>
  </div>`;
}

function renderChatShell() {
  const m = state.messages;
  const panel = $('#chat-panel');
  if (!panel) return;
  const o = m.other || {};
  panel.innerHTML = `
    <div class="chat-head">
      <button class="chat-back" id="chat-back" type="button" aria-label="Back to conversations">${icon('arrow-left')}</button>
      ${avatarHTML(o, 'md', { online: true })}
      ${chatHeaderInfoHTML(o)}
      <div class="chat-head-actions">
        <a class="btn-icon" href="#/profile/${o.id}" title="View profile" aria-label="View profile">${icon('user')}</a>
        <button class="btn btn-ghost btn-sm" type="button" id="chat-book-btn">${icon('calendar-plus')} Book session</button>
      </div>
    </div>
    <div class="chat-messages" id="chat-messages"></div>
    <div class="chat-composer">
      <textarea id="chat-input" rows="1" maxlength="2000" placeholder="Message ${esc(o.name || 'student')}…" aria-label="Type a message"></textarea>
      <button class="send-btn" id="chat-send" type="button" aria-label="Send message">${icon('send')}</button>
    </div>`;

  const bookBtn = $('#chat-book-btn');
  if (bookBtn) {
    bookBtn.dataset.bookGuest = o.id || '';
    bookBtn.dataset.guestName = o.name || '';
    bookBtn.dataset.skill = '';
  }

  $('#chat-back')?.addEventListener('click', () => {
    m.activeId = null;
    $('#messages-layout')?.classList.remove('chat-open');
    renderConvList();
    renderEmptyChatPanel();
    history.replaceState(null, '', '#/messages');
  });

  const input = $('#chat-input');
  input?.addEventListener('input', autoResizeChatInput);
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      sendChatMessage();
    }
  });
  $('#chat-send')?.addEventListener('click', sendChatMessage);
}

function autoResizeChatInput() {
  const input = $('#chat-input');
  if (!input) return;
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 120) + 'px';
}

function updateChatHeader() {
  const m = state.messages;
  const panel = $('#chat-panel');
  if (!panel || !m.other) return;
  const info = panel.querySelector('.chat-head-info');
  if (info) info.outerHTML = chatHeaderInfoHTML(m.other);
  const wrap = panel.querySelector('.avatar-wrap');
  if (wrap) wrap.outerHTML = avatarHTML(m.other, 'md', { online: true });
  const bookBtn = $('#chat-book-btn');
  if (bookBtn) { bookBtn.dataset.bookGuest = m.other.id || ''; bookBtn.dataset.guestName = m.other.name || ''; }
}

async function openConversation(id, opts = {}) {
  const m = state.messages;
  const conv = m.convs.find((c) => c.id === id);
  if (!conv) { showToast('Conversation not found.', 'error'); return; }
  m.activeId = id;
  m.messages = [];
  m.lastId = 0;
  m.other = conv.other_user || null;
  conv.unread_count = 0;
  updateUnreadFromConvs(m.convs);

  if (opts.push !== false) history.replaceState(null, '', '#/messages/' + id);

  $('#messages-layout')?.classList.add('chat-open');
  renderConvList();
  renderChatShell();
  renderChatMessages(false);

  try {
    const data = await api(`/conversations/${id}/messages?after_id=0`);
    if (m.activeId !== id || !$('#chat-messages')) return;
    if (data.other_user) m.other = { ...(m.other || {}), ...data.other_user };
    m.messages = data.messages || [];
    m.lastId = m.messages.reduce((max, x) => Math.max(max, x.id), 0);
    if (m.messages.length) {
      const last = m.messages[m.messages.length - 1];
      conv.last_message = last;
      conv.updated_at = last.created_at;
    }
    renderConvList();
    updateChatHeader();
    renderChatMessages(true);
    const input = $('#chat-input');
    if (input && !chatIsMobile()) input.focus({ preventScroll: true });
  } catch (err) {
    if (m.activeId === id && $('#chat-messages')) {
      $('#chat-messages').innerHTML = `<div class="chat-empty" style="margin:auto"><div class="chat-empty-icon">${icon('alert-circle')}</div><h3>Could not load messages</h3><p>${esc(err.message)}</p></div>`;
    }
  }
}

function messageRowHTML(msg, prev, other) {
  const d = parseDate(msg.created_at);
  const prevD = prev ? parseDate(prev.created_at) : null;
  const showDay = !prevD || !d || prevD.toDateString() !== d.toDateString();
  const sameSenderAsPrev = prev && prev.sender_id === msg.sender_id && !showDay;
  const sender = msg.is_mine
    ? { name: state.user?.name, avatar_color: state.user?.avatar_color, avatar_url: state.user?.avatar_url }
    : { name: other?.name, avatar_color: other?.avatar_color, avatar_url: other?.avatar_url };
  return `${showDay ? `<div class="day-divider">${esc(dayLabel(msg.created_at))}</div>` : ''}
    <div class="msg-row ${msg.is_mine ? 'mine' : ''} ${sameSenderAsPrev ? '' : 'first'}">
      ${avatarHTML(sender, 'xs')}
      <div class="msg-bubble-wrap">
        ${!sameSenderAsPrev ? `<span class="msg-time" style="margin:0 0 4px 2px">${esc(fmtTime(msg.created_at))}</span>` : ''}
        <div class="msg-bubble">${esc(msg.content)}</div>
      </div>
    </div>`;
}

function renderChatMessages(scrollToBottom = false) {
  const box = $('#chat-messages');
  if (!box) return;
  const m = state.messages;
  if (!m.messages.length) {
    const o = m.other || {};
    box.innerHTML = `<div class="chat-empty" style="margin:auto">
      <div class="chat-empty-icon">${icon('message-circle')}</div>
      <h3>Say hi to ${esc((o.name || 'them').split(' ')[0])} 👋</h3>
      <p>Introduce yourself, ask what they'd like to learn or suggest a skill swap. Messages sync live.</p>
    </div>`;
    return;
  }
  box.innerHTML = m.messages.map((msg, i) => messageRowHTML(msg, m.messages[i - 1], m.other)).join('');
  if (scrollToBottom) box.scrollTop = box.scrollHeight;
}

async function sendChatMessage() {
  const m = state.messages;
  const input = $('#chat-input');
  const convId = m.activeId;
  if (!input || !convId) return;
  const content = input.value.trim();
  if (!content) return;
  const sendBtn = $('#chat-send');
  if (sendBtn) sendBtn.disabled = true;
  try {
    const data = await api(`/conversations/${convId}/messages`, { method: 'POST', body: { content } });
    if (m.activeId === convId) {
      if (input.value.trim() === content) { input.value = ''; input.style.height = 'auto'; }
      addMessagesToChat([data.message]);
      input.focus({ preventScroll: true });
    }
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (sendBtn) sendBtn.disabled = false;
  }
}

function addMessagesToChat(incoming) {
  const m = state.messages;
  const existing = new Set(m.messages.map((x) => x.id));
  const fresh = incoming.filter((x) => x && !existing.has(x.id));
  if (!fresh.length) return;
  m.messages.push(...fresh);
  m.lastId = Math.max(m.lastId, ...fresh.map((x) => x.id));
  const conv = m.convs.find((c) => c.id === m.activeId);
  if (conv) {
    const last = fresh[fresh.length - 1];
    conv.last_message = last;
    conv.updated_at = last.created_at;
    conv.unread_count = 0;
    // Move active conversation to the top, like a real inbox.
    m.convs.sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
  }
  renderConvList();
  renderChatMessages(true);
}

function startMessagePolling() {
  addPageTimer(setInterval(pollActiveConversation, CHAT_POLL_MS));
  addPageTimer(setInterval(refreshConversations, CONV_POLL_MS));
}

async function pollActiveConversation() {
  const m = state.messages;
  const id = m.activeId;
  if (!id || !$('#chat-messages') || document.hidden) return;
  try {
    const data = await api(`/conversations/${id}/messages?after_id=${m.lastId}`, { noRedirect: true });
    if (m.activeId !== id || !$('#chat-messages')) return;
    const incoming = data.messages || [];
    if (incoming.length) {
      if (data.other_user) {
        const presenceChanged = m.other && m.other.online !== data.other_user.online;
        m.other = { ...(m.other || {}), ...data.other_user };
        if (presenceChanged) updateChatHeader();
      }
      addMessagesToChat(incoming);
    }
  } catch (_) { /* transient polling errors are ignored */ }
}

async function refreshConversations() {
  if (!$('#conv-list') || document.hidden) return;
  const m = state.messages;
  try {
    const data = await api('/conversations', { noRedirect: true });
    if (!$('#conv-list')) return;
    m.convs = data.conversations || [];
    if (m.activeId) {
      const active = m.convs.find((c) => c.id === m.activeId);
      if (active) active.unread_count = 0;
    }
    updateUnreadFromConvs(m.convs);
    renderConvList();
  } catch (_) { /* ignore */ }
}

async function startConversation(userId) {
  if (!userId) return;
  if (Number(userId) === Number(state.user?.id)) { navigate('/profile'); return; }
  try {
    const data = await api('/conversations', { method: 'POST', body: { user_id: Number(userId) } });
    const conv = data.conversation;
    if (data.created) showToast(`Conversation started with ${conv.other_user?.name || 'student'}.`, 'success');
    navigate('/messages/' + conv.id);
  } catch (err) {
    showToast(err.message, 'error');
  }
}
