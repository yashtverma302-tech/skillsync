/* SkillSync — Collaboration rooms (list + live room modal with polling) */

const ROOM_POLL_MS = 2500;

function roomIconName(skill) {
  const s = String(skill || '').toLowerCase();
  if (/code|program|python|javascript|react|web|java|software|dev/.test(s)) return 'code';
  if (/design|figma|ui|ux|graphic|art|photo/.test(s)) return 'palette';
  if (/market|business|startup|finance|excel/.test(s)) return 'briefcase';
  if (/language|spanish|english|french|speak|writing/.test(s)) return 'globe';
  if (/machine|ml|data|ai|science|math|physics/.test(s)) return 'brain';
  if (/video|edit|film|music/.test(s)) return 'video';
  return 'users';
}

/* --------------------------------------------------------------------------
   Rooms page
   -------------------------------------------------------------------------- */
async function showRooms(seq) {
  mountShell('rooms', pageLoader('Opening collaboration rooms…'));
  try {
    const data = await api('/rooms');
    if (seq !== state.routeSeq) return;
    state.rooms.list = data.rooms || [];
    state.rooms.loaded = true;
    setPageContent(roomsPageHTML());
    bindRoomsPage();
    window.scrollTo(0, 0);
  } catch (err) {
    if (seq === state.routeSeq) setPageContent(errorState(err.message));
  }
}

async function reloadRooms() {
  try {
    const data = await api('/rooms');
    state.rooms.list = data.rooms || [];
    if ($('#rooms-grid')) {
      setPageContent(roomsPageHTML());
      bindRoomsPage();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function roomCardHTML(r) {
  const last = r.last_message;
  const hostName = (r.members && r.members[0] && r.members[0].name) || '';
  const lastHTML = last
    ? `<b>${esc(last.sender_name || 'Member')}:</b> ${esc(last.content)}`
    : 'No messages yet — start the conversation.';
  return `<article class="glass room-card" data-open-room="${r.id}" tabindex="0" role="button" aria-label="Open room ${esc(r.name)}">
    <div class="room-top">
      <span class="room-icon">${icon(roomIconName(r.skill))}</span>
      <div class="room-top-info">
        <h3>${esc(r.name)}</h3>
        <span>${esc(r.skill || 'General collaboration')}${hostName ? ` · hosted by ${esc(hostName)}` : ''}</span>
      </div>
      ${r.is_member ? `<span class="chip chip-green">Joined</span>` : `<span class="chip chip-amber">Open</span>`}
    </div>
    <p class="room-desc">${esc(r.description || 'A space to swap resources, ask questions and build together.')}</p>
    <div class="room-last">${lastHTML}</div>
    <div class="room-foot">
      ${avatarStackHTML(r.members, 4, 'xs')}
      <span class="member-count">${r.member_count} member${r.member_count === 1 ? '' : 's'}</span>
      <button class="btn ${r.is_member ? 'btn-outline' : 'btn-primary'} btn-sm" type="button" data-open-room="${r.id}">
        ${icon('message-square')} ${r.is_member ? 'Open room' : 'Join room'}
      </button>
    </div>
  </article>`;
}

function roomsPageHTML() {
  const rooms = state.rooms.list || [];
  const joined = rooms.filter((r) => r.is_member).length;
  return `
  <div class="page-head">
    <div>
      <div class="eyebrow-sm">Collaboration rooms</div>
      <h1>Build together in live rooms</h1>
      <p class="page-sub">Topic-based spaces where students share resources, ask questions and team up on projects. Messages sync live, and joining a room takes one click.</p>
    </div>
    <div class="page-actions">
      <a class="btn btn-outline" href="#/sessions">${icon('video')} My sessions</a>
      <button class="btn btn-primary" type="button" id="new-room-btn">${icon('plus')} New room</button>
    </div>
  </div>

  <div class="info-banner">
    <span class="info-banner-icon">${icon('users')}</span>
    <div class="info-banner-text"><b>Rooms are for collaboration, not booking.</b> Every learning session gets its own private prep room automatically — these community rooms are open to everyone.</div>
    <div class="info-banner-steps">
      <span><span class="num">${joined}</span> joined</span>
      <span><span class="num">${rooms.length}</span> total rooms</span>
    </div>
  </div>

  ${rooms.length
    ? `<div class="room-grid" id="rooms-grid">${rooms.map(roomCardHTML).join('')}</div>`
    : `<div class="glass card">${emptyState('users', 'No rooms yet', 'Create the first collaboration room and invite classmates to swap ideas, resources and feedback.', `<button class="btn btn-primary btn-sm" type="button" data-new-room>${icon('plus')} Create a room</button>`)}</div>`}`;
}

function bindRoomsPage() {
  $('#new-room-btn')?.addEventListener('click', openCreateRoomModal);
}

/* --------------------------------------------------------------------------
   Create room modal
   -------------------------------------------------------------------------- */
function openCreateRoomModal() {
  openModal(modalShell({
    title: 'Create a collaboration room',
    subtitle: 'Give your room a clear topic so the right students drop in.',
    body: `
      <div class="form-error" id="new-room-error" role="alert">${icon('alert-circle')}<span></span></div>
      <form id="new-room-form" novalidate>
        <div class="field">
          <label for="room-name">Room name</label>
          <input class="input" type="text" id="room-name" maxlength="80" placeholder="e.g. Hackathon Team Finder" required>
        </div>
        <div class="field">
          <label for="room-skill">Focus skill <span class="optional">optional</span></label>
          <input class="input" type="text" id="room-skill" list="room-skill-options" maxlength="40" placeholder="e.g. Web Development" autocomplete="off">
          ${skillDatalistHTML('room-skill-options')}
        </div>
        <div class="field" style="margin-bottom:0">
          <label for="room-desc">What is this room for? <span class="optional">optional</span></label>
          <textarea class="textarea" id="room-desc" maxlength="400" placeholder="Share goals, resources, questions or meetup plans…"></textarea>
        </div>
      </form>`,
    footer: `<button class="btn btn-outline" type="button" onclick="closeModal()">Cancel</button>
             <button class="btn btn-primary" type="submit" form="new-room-form" id="new-room-submit">${icon('plus')} Create room</button>`,
  }));

  const errorBox = $('#new-room-error');
  const submitBtn = $('#new-room-submit');
  const original = submitBtn.innerHTML;

  $('#new-room-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideFormError(errorBox);
    const payload = {
      name: $('#room-name').value.trim(),
      skill: $('#room-skill').value.trim(),
      description: $('#room-desc').value.trim(),
    };
    if (payload.name.length < 3) { showFormError(errorBox, 'Room name must be at least 3 characters.'); return; }
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="spinner"></span> Creating…`;
    try {
      const res = await api('/rooms', { method: 'POST', body: payload });
      closeModal();
      showToast(res.message || 'Room created!', 'success');
      if (parseRoute().path === '/rooms') await reloadRooms();
      else navigate('/rooms');
    } catch (err) {
      showFormError(errorBox, err.message);
      submitBtn.disabled = false;
      submitBtn.innerHTML = original;
    }
  });
  setTimeout(() => $('#room-name')?.focus({ preventScroll: true }), 80);
}

/* --------------------------------------------------------------------------
   Room modal
   -------------------------------------------------------------------------- */
function stopRoomPolling() {
  const rm = state.roomModal;
  if (rm && rm.poll) {
    clearInterval(rm.poll);
    rm.poll = null;
  }
  if (rm) rm.roomId = null;
}

function roomMembersRowHTML(room) {
  return `${avatarStackHTML(room.members || [], 8, 'xs')}
    <span class="room-members-label">${room.member_count || (room.members || []).length} member${(room.member_count || 0) === 1 ? '' : 's'}${room.skill ? ` · ${esc(room.skill)}` : ''}</span>
    <span style="margin-left:auto;display:inline-flex;gap:6px;align-items:center">
      ${room.is_private ? `<span class="chip chip-amber">${icon('lock')} Private</span>` : `<span class="chip chip-green">${icon('globe')} Open room</span>`}
    </span>`;
}

function roomMessageHTML(m) {
  const mine = Number(m.user_id) === Number(state.user?.id);
  const s = m.sender || { name: 'Member', avatar_color: '#7C3AED' };
  return `<div class="room-msg ${mine ? 'mine' : ''}">
    ${avatarHTML(s, 'sm')}
    <div class="room-msg-body">
      <div class="room-msg-head"><b>${esc(mine ? 'You' : (s.name || 'Member'))}</b><span>${esc(shortMessageTime(m.created_at))}</span></div>
      <div class="room-msg-bubble">${esc(m.content)}</div>
    </div>
  </div>`;
}

function roomMessagesInnerHTML(messages) {
  if (!messages || !messages.length) {
    return `<div class="room-empty" style="margin:auto;text-align:center;color:var(--muted);font-size:.84rem;line-height:1.6;padding:30px 10px">
      <div class="chat-empty-icon" style="margin:0 auto 10px">${icon('message-square')}</div>
      No messages yet. Say hello and get the collaboration started!
    </div>`;
  }
  return messages.map(roomMessageHTML).join('');
}

function roomModalHTML(room, messages) {
  const joined = !!room.is_member;
  return `
    <div class="room-modal-head">
      <span class="room-icon">${icon(roomIconName(room.skill))}</span>
      <div class="room-modal-title">
        <h2>${esc(room.name)}</h2>
        <p>${esc(room.description || 'A space to share resources, ask questions and build together.')}</p>
      </div>
      <button class="modal-close" type="button" onclick="closeModal()" aria-label="Close room">${icon('x')}</button>
    </div>
    <div class="room-members-row" id="room-members-row">${roomMembersRowHTML(room)}</div>
    <div class="room-chat-messages" id="room-chat-messages">${roomMessagesInnerHTML(messages)}</div>
    ${joined
      ? `<div class="chat-composer">
           <textarea id="room-chat-input" rows="1" maxlength="1500" placeholder="Message #${esc(room.name)}…" aria-label="Message room"></textarea>
           <button class="send-btn" id="room-chat-send" type="button" aria-label="Send message">${icon('send')}</button>
         </div>`
      : `<div class="room-join-bar">
           <span>${icon('users', 'icon-sm')} Join this room to take part in the conversation.</span>
           <button class="btn btn-primary btn-sm" type="button" id="room-join-btn">${icon('user-plus')} Join room</button>
         </div>`}`;
}

function scrollRoomToBottom() {
  const box = $('#room-chat-messages');
  if (box) box.scrollTop = box.scrollHeight;
}

function paintRoomModal(room, messages, scroll = true) {
  const modal = $('.modal.room-modal');
  if (!modal) return;
  modal.innerHTML = roomModalHTML(room, messages);
  bindRoomModal();
  if (scroll) scrollRoomToBottom();
}

function bindRoomModal() {
  const rm = state.roomModal;
  const input = $('#room-chat-input');
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      sendRoomMessage();
    }
  });
  input?.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 110) + 'px';
  });
  $('#room-chat-send')?.addEventListener('click', sendRoomMessage);
  $('#room-join-btn')?.addEventListener('click', joinOpenRoom);
  if (input && !window.matchMedia('(max-width: 600px)').matches) {
    setTimeout(() => input.focus({ preventScroll: true }), 60);
  }
}

async function joinOpenRoom() {
  const rm = state.roomModal;
  if (!rm || !rm.roomId) return;
  const btn = $('#room-join-btn');
  setBtnLoading(btn, 'Joining…');
  try {
    const res = await api(`/rooms/${rm.roomId}/join`, { method: 'POST' });
    if (state.roomModal !== rm || !$('.modal.room-modal')) return;
    rm.room = res.room;
    // Keep the latest membership state in the rooms list.
    const inList = state.rooms.list.find((r) => r.id === rm.room.id);
    if (inList) Object.assign(inList, res.room);
    paintRoomModal(rm.room, rm.messages || [], true);
    if (parseRoute().path === '/rooms' && $('#rooms-grid')) {
      setPageContent(roomsPageHTML());
      bindRoomsPage();
    }
    showToast(res.message || 'Joined the room!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
    resetBtn(btn);
  }
}

async function openRoomModal(roomId) {
  const id = Number(roomId);
  if (!id) return;
  stopRoomPolling();
  const rm = { roomId: id, room: null, messages: [], lastId: 0, poll: null };
  state.roomModal = rm;
  openModal(`<div class="room-loading">${pageLoader('Opening room…')}</div>`, { modalClass: 'room-modal', focus: false });
  try {
    const data = await api(`/rooms/${id}/messages?after_id=0`);
    if (state.roomModal !== rm || !$('.modal.room-modal')) return;
    rm.room = data.room;
    rm.messages = data.messages || [];
    rm.lastId = rm.messages.reduce((max, m) => Math.max(max, m.id), 0);
    paintRoomModal(rm.room, rm.messages, true);
    rm.poll = setInterval(pollRoomModal, ROOM_POLL_MS);
  } catch (err) {
    if (state.roomModal === rm) {
      showToast(err.message, 'error');
      closeModal();
    }
  }
}

async function pollRoomModal() {
  const rm = state.roomModal;
  const id = rm?.roomId;
  if (!id || !$('#room-chat-messages') || document.hidden) return;
  try {
    const data = await api(`/rooms/${id}/messages?after_id=${rm.lastId}`, { noRedirect: true });
    if (state.roomModal !== rm || rm.roomId !== id || !$('#room-chat-messages')) return;
    if (data.room) {
      rm.room = data.room;
      const row = $('#room-members-row');
      if (row) row.innerHTML = roomMembersRowHTML(data.room);
      const inList = state.rooms.list.find((r) => r.id === id);
      if (inList) {
        inList.members = data.room.members;
        inList.member_count = data.room.member_count;
        inList.is_member = data.room.is_member;
      }
    }
    const incoming = (data.messages || []).filter((m) => !rm.messages.some((x) => x.id === m.id));
    if (incoming.length) {
      rm.messages.push(...incoming);
      rm.lastId = Math.max(rm.lastId, ...incoming.map((m) => m.id));
      const box = $('#room-chat-messages');
      if (box) {
        box.innerHTML = roomMessagesInnerHTML(rm.messages);
        scrollRoomToBottom();
      }
      const latest = incoming[incoming.length - 1];
      const inList = state.rooms.list.find((r) => r.id === id);
      if (inList) {
        inList.last_message = {
          content: latest.content,
          created_at: latest.created_at,
          sender_name: latest.sender?.name || 'Member',
        };
      }
    }
  } catch (_) { /* Keep the room open through transient polling errors. */ }
}

async function sendRoomMessage() {
  const rm = state.roomModal;
  const input = $('#room-chat-input');
  if (!rm?.roomId || !input) return;
  const content = input.value.trim();
  if (!content) return;
  const btn = $('#room-chat-send');
  if (btn) btn.disabled = true;
  input.value = '';
  input.style.height = 'auto';
  try {
    const res = await api(`/rooms/${rm.roomId}/messages`, { method: 'POST', body: { content } });
    if (state.roomModal !== rm || !$('#room-chat-messages')) return;
    const msg = res.message;
    if (msg && !rm.messages.some((m) => m.id === msg.id)) {
      rm.messages.push(msg);
      rm.lastId = Math.max(rm.lastId, msg.id);
      const box = $('#room-chat-messages');
      if (box) {
        box.innerHTML = roomMessagesInnerHTML(rm.messages);
        scrollRoomToBottom();
      }
      const inList = state.rooms.list.find((r) => r.id === rm.roomId);
      if (inList) {
        inList.last_message = { content: msg.content, created_at: msg.created_at, sender_name: msg.sender?.name || state.user?.name };
      }
    }
  } catch (err) {
    if (state.roomModal === rm && input) input.value = content;
    showToast(err.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
    input?.focus({ preventScroll: true });
  }
}
