const APP_KEY = '1136261230225602#chen18';
const WebIM = window.WebIM;

const OFFICIAL_CODE = 'CHEN18-OFFICIAL-9X7K2M';
const ADMIN_CODES = ['CHEN18-7K2M9X4P-8R3T6W1Z'];

let conn = null;
let currentUser = null;
let currentChat = null;
let friends = [];

const $ = id => document.getElementById(id);

function setMsg(text, isError) {
  const p = $('auth-msg');
  if (!p) return;
  p.style.color = isError ? '#f04747' : '#43b581';
  p.textContent = text;
}

function resolveRole(code) {
  if (!code) return 'member';
  const clean = code.trim().toUpperCase();
  if (clean === OFFICIAL_CODE) return 'official';
  if (ADMIN_CODES.includes(clean)) return 'admin';
  return 'member';
}

function roleLabel(role) {
  return { official: '官方', admin: '管理员', member: '成员' }[role] || '成员';
}

function loadFriends() {
  try {
    friends = JSON.parse(localStorage.getItem('chen18_friends') || '[]');
  } catch { friends = []; }
}

function saveFriends() {
  localStorage.setItem('chen18_friends', JSON.stringify(friends));
}

if (!WebIM) {
  setMsg('环信 SDK 未加载，请检查网络或 CDN', true);
} else {
  $('btn-register').onclick = async () => {
    const username = $('username').value.trim();
    const password = $('password').value.trim();
    if (!username || !password) { setMsg('用户名和密码都要填', true); return; }
    setMsg('正在注册...', false);
    try {
      await WebIM.registerUser({ username, password });
      setMsg('注册成功，请点登录', false);
    } catch (e) {
      setMsg('注册失败：' + (e.message || JSON.stringify(e)), true);
    }
  };

  $('btn-login').onclick = async () => {
    const username = $('username').value.trim();
    const password = $('password').value.trim();
    if (!username || !password) { setMsg('用户名和密码都要填', true); return; }
    setMsg('正在连接...', false);

    try {
      conn = new WebIM.connection({
        appKey: APP_KEY,
        url: 'wss://im-api.easemob.com/ws',
        apiUrl: 'https://a1.easemob.com',
        isHttpDNS: true,
        heartBeatWait: 30000,
        autoReconnect: true
      });

      conn.listen({
        onOpened: () => {
          currentUser = username;
          const role = resolveRole($('role-code').value);
          localStorage.setItem('chen18_role', role);
          localStorage.setItem('chen18_user', username);
          loadFriends();
          $('auth-view').style.display = 'none';
          $('app-view').style.display = 'flex';
          $('current-user').textContent = '辰18 · ' + username + '（' + roleLabel(role) + '）';
          renderFriends();
          loadJoinedGroups();
        },
        onMessage: msg => {
          const isCurrent =
            (msg.chatType === 'singleChat' && currentChat?.type === 'singleChat' && msg.from === currentChat.id) ||
            (msg.chatType === 'groupChat' && currentChat?.type === 'groupChat' && msg.groupId === currentChat.id);
          if (isCurrent) {
            renderMessage(msg.from, msg.data, false);
          }
        },
        onError: e => {
          setMsg('连接错误：' + (e.message || JSON.stringify(e)), true);
        }
      });

      await conn.open({ user: username, pwd: password });
    } catch (e) {
      setMsg('登录失败：' + (e.message || JSON.stringify(e)), true);
    }
  };

  $('btn-logout').onclick = () => {
    localStorage.removeItem('chen18_user');
    localStorage.removeItem('chen18_role');
    if (conn) conn.close();
    location.reload();
  };

  $('btn-add-friend').onclick = () => {
    const name = prompt('输入对方用户名');
    if (!name) return;
    const clean = name.trim();
    if (!clean || friends.includes(clean)) return;
    friends.push(clean);
    saveFriends();
    renderFriends();
  };

  function renderFriends() {
    const ul = $('friend-list');
    ul.innerHTML = '';
    friends.forEach(name => {
      const li = document.createElement('li');
      li.textContent = name;
      li.onclick = async () => {
        document.querySelectorAll('#friend-list li, #group-list li').forEach(x => x.classList.remove('active'));
        li.classList.add('active');
        currentChat = { type: 'singleChat', id: name, name };
        $('chat-header').textContent = '私聊 · ' + name;
        await loadMessages(name, 'singleChat');
      };
      ul.appendChild(li);
    });
  }

  $('btn-join-group').onclick = async () => {
    const groupId = prompt('输入群聊 ID');
    if (!groupId || !conn) return;
    try {
      await conn.joinGroup({ groupId });
      currentChat = { type: 'groupChat', id: groupId, name: groupId };
      $('chat-header').textContent = '群聊：' + groupId;
      await loadMessages(groupId, 'groupChat');
    } catch (e) {
      alert('加入群聊失败：' + (e.message || JSON.stringify(e)));
    }
  };

  async function loadJoinedGroups() {
    const ul = $('group-list');
    ul.innerHTML = '';
    try {
      const res = await conn.getJoinedGroups({ pageNum: 1, pageSize: 50 });
      const groups = res.data || [];
      groups.forEach(g => {
        const li = document.createElement('li');
        li.textContent = g.groupname || g.groupId;
        li.onclick = async () => {
          document.querySelectorAll('#friend-list li, #group-list li').forEach(x => x.classList.remove('active'));
          li.classList.add('active');
          currentChat = { type: 'groupChat', id: g.groupId, name: g.groupname || g.groupId };
          $('chat-header').textContent = '群聊 · ' + (g.groupname || g.groupId);
          await loadMessages(g.groupId, 'groupChat');
        };
        ul.appendChild(li);
      });
    } catch (e) {
      console.error(e);
    }
  }

  async function loadMessages(targetId, chatType) {
    const box = $('messages');
    box.innerHTML = '';
    try {
      const res = await conn.getHistoryMessages({
        targetId,
        chatType,
        pageSize: 50
      });
      (res.data || []).reverse().forEach(m => {
        renderMessage(m.from, m.data, m.from === currentUser);
      });
    } catch (e) {
      console.error(e);
    }
  }

  function renderMessage(from, data, mine) {
    const box = $('messages');
    const div = document.createElement('div');
    div.className = 'msg ' + (mine ? 'mine' : 'other');
    div.innerHTML = `<div class="name">${from}</div>${data}`;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  $('btn-send').onclick = async () => {
    const input = $('msg-input');
    const text = input.value.trim();
    if (!text || !currentChat || !conn) return;
    input.value = '';
    try {
      const msg = WebIM.message.create({
        type: 'txt',
        msg: text,
        to: currentChat.id,
        chatType: currentChat.type
      });
      await conn.send(msg);
      renderMessage(currentUser, text, true);
    } catch (e) {
      alert('发送失败：' + (e.message || JSON.stringify(e)));
    }
  };

  $('msg-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') $('btn-send').click();
  });
}
