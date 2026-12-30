import WebIM from 'https://cdn.jsdelivr.net/npm/easemob-websdk@4.11.0/esm/index.js';

const APP_KEY = '1136261230225602#chen18';

let conn = null;
let currentUser = null;
let currentGroupId = null;

const $ = id => document.getElementById(id);

$('btn-register').onclick = async () => {
  const username = $('username').value.trim();
  const password = $('password').value.trim();
  if (!username || !password) { $('auth-msg').textContent = '用户名和密码都要填'; return; }
  try {
    await WebIM.registerUser({
      username,
      password
    });
    $('auth-msg').textContent = '注册成功，请点登录';
    $('auth-msg').style.color = '#43b581';
  } catch (e) {
    $('auth-msg').style.color = '#f04747';
    $('auth-msg').textContent = '注册失败：' + (e.message || e);
  }
};

$('btn-login').onclick = async () => {
  const username = $('username').value.trim();
  const password = $('password').value.trim();
  if (!username || !password) { $('auth-msg').textContent = '用户名和密码都要填'; return; }

  conn = new WebIM.connection({
    appKey: APP_KEY,
    url: 'wss://im-api.easemob.com/ws',
    apiUrl: 'https://a1.easemob.com',
    isHttpDNS: true,
    heartBeatWait: 30000,
    autoReconnect: true
  });

  conn.listen({
    onOpened: async () => {
      currentUser = username;
      $('auth-view').style.display = 'none';
      $('app-view').style.display = 'flex';
      $('current-user').textContent = '辰18 · ' + username;
      await loadJoinedGroups();
    },
    onMessage: msg => {
      if (msg.groupId === currentGroupId) {
        renderMessage(msg.from, msg.data, false);
      }
    },
    onError: e => {
      $('auth-msg').textContent = '连接错误：' + (e.message || e);
    }
  });

  try {
    await conn.open({
      user: username,
      pwd: password
    });
  } catch (e) {
    $('auth-msg').textContent = '登录失败：' + (e.message || e);
  }
};

$('btn-logout').onclick = () => {
  if (conn) conn.close();
  location.reload();
};

$('btn-join-group').onclick = async () => {
  const groupId = prompt('输入群聊 ID');
  if (!groupId || !conn) return;
  try {
    await conn.joinGroup({ groupId });
    currentGroupId = groupId;
    $('chat-header').textContent = '群聊：' + groupId;
    await loadMessages(groupId);
  } catch (e) {
    alert('加入群聊失败：' + (e.message || e));
  }
};

async function loadJoinedGroups() {
  const ul = $('group-list');
  ul.innerHTML = '';
  try {
    const res = await conn.getJoinedGroups({
      pageNum: 1,
      pageSize: 50
    });
    const groups = res.data || [];
    groups.forEach(g => {
      const li = document.createElement('li');
      li.textContent = g.groupname || g.groupId;
      li.onclick = async () => {
        document.querySelectorAll('#group-list li').forEach(x => x.classList.remove('active'));
        li.classList.add('active');
        currentGroupId = g.groupId;
        $('chat-header').textContent = g.groupname || g.groupId;
        await loadMessages(g.groupId);
      };
      ul.appendChild(li);
    });
  } catch (e) {
    console.error(e);
  }
}

async function loadMessages(groupId) {
  const box = $('messages');
  box.innerHTML = '';
  try {
    const res = await conn.getHistoryMessages({
      targetId: groupId,
      chatType: 'groupChat',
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
  if (!text || !currentGroupId || !conn) return;
  input.value = '';
  try {
    const msg = WebIM.message.create({
      type: 'txt',
      msg: text,
      to: currentGroupId,
      chatType: 'groupChat'
    });
    await conn.send(msg);
    renderMessage(currentUser, text, true);
  } catch (e) {
    alert('发送失败：' + (e.message || e));
  }
};

$('msg-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') $('btn-send').click();
});
