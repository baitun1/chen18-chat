const APP_KEY = '1136261230225602#chen18';
const IMSDK = window.IMSDK;

let client = null;
let currentUser = null;
let currentChat = null;
let friends = [];
let posts = [];

const $ = id => document.getElementById(id);

function setMsg(text, isError) {
  const p = $('auth-msg');
  if (!p) return;
  p.style.color = isError ? '#f04747' : '#43b581';
  p.textContent = text;
}

function loadFriends() {
  try { friends = JSON.parse(localStorage.getItem('chen18_friends') || '[]'); }
  catch { friends = []; }
}
function saveFriends() { localStorage.setItem('chen18_friends', JSON.stringify(friends)); }

function loadPosts() {
  try { posts = JSON.parse(localStorage.getItem('chen18_posts') || '[]'); }
  catch { posts = []; }
}
function savePosts() { localStorage.setItem('chen18_posts', JSON.stringify(posts)); }

function showPostsView(show) {
  $('posts-view').style.display = show ? 'flex' : 'none';
  $('messages').style.display = show ? 'none' : 'flex';
  $('input-row').style.display = show ? 'none' : 'flex';
}

$('btn-login').onclick = async () => {
  setMsg('已点击', false);
  if (!IMSDK) {
    setMsg('SDK 未加载', true);
    return;
  }
  const userId = $('userid').value.trim();
  const token = $('token').value.trim();
  if (!userId || !token) { setMsg('请填写完整', true); return; }
  setMsg('正在连接...', false);

  try {
    client = IMSDK.ChatClient.init({
      appKey: APP_KEY,
      managers: [IMSDK.ChatManager]
    });

    await client.login({ userId, token });
    currentUser = userId;
    loadFriends();
    loadPosts();

    $('auth-view').style.display = 'none';
    $('app-view').style.display = 'flex';
    $('current-user').textContent = userId;
    renderFriends();
    renderPosts();
    loadJoinedGroups();
  } catch (e) {
    setMsg('登录失败：' + (e.message || JSON.stringify(e)), true);
  }
};

$('btn-logout').onclick = () => {
  if (client) client.logout();
  location.reload();
};

$('btn-add-friend').onclick = () => {
  const name = prompt('输入对方用户 ID');
  if (!name) return;
  const clean = name.trim();
  if (!clean || friends.includes(clean)) return;
  friends.push(clean);
  saveFriends();
  renderFriends();
};

$('btn-posts').onclick = () => {
  currentChat = null;
  $('chat-header').textContent = '动态';
  showPostsView(true);
  renderPosts();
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
      showPostsView(false);
      currentChat = { type: 'singleChat', id: name, name };
      $('chat-header').textContent = '私聊 · ' + name;
      await loadMessages(name, 'singleChat');
    };
    ul.appendChild(li);
  });
}

$('btn-join-group').onclick = async () => {
  const groupId = prompt('输入群聊 ID');
  if (!groupId || !client) return;
  try {
    await client.groupManager.joinPublicGroup({ groupId });
    showPostsView(false);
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
    const res = await client.groupManager.fetchJoinedGroups({ pageSize: 50 });
    const groups = res.data || [];
    groups.forEach(g => {
      const li = document.createElement('li');
      li.textContent = g.groupName || g.groupId;
      li.onclick = async () => {
        document.querySelectorAll('#friend-list li, #group-list li').forEach(x => x.classList.remove('active'));
        li.classList.add('active');
        showPostsView(false);
        currentChat = { type: 'groupChat', id: g.groupId, name: g.groupName || g.groupId };
        $('chat-header').textContent = '群聊 · ' + (g.groupName || g.groupId);
        await loadMessages(g.groupId, 'groupChat');
      };
      ul.appendChild(li);
    });
  } catch (e) { console.error(e); }
}

async function loadMessages(targetId, chatType) {
  const box = $('messages');
  box.innerHTML = '';
  try {
    const res = await client.chatManager.fetchHistoryMessages({
      targetId,
      chatType,
      pageSize: 50
    });
    (res.data || []).reverse().forEach(m => {
      renderMessage(m.from, m.body?.content || '[消息]', m.from === currentUser);
    });
  } catch (e) { console.error(e); }
}

function renderMessage(from, content, mine) {
  const box = $('messages');
  const div = document.createElement('div');
  div.className = 'msg ' + (mine ? 'mine' : 'other');
  div.innerHTML = `<div class="name">${from}</div>${content}`;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function renderPosts() {
  const box = $('post-list');
  box.innerHTML = '';
  posts.slice().reverse().forEach(p => {
    const div = document.createElement('div');
    div.className = 'msg other';
    div.innerHTML = `<div class="name">${p.author}</div>${p.content}`;
    box.appendChild(div);
  });
}

$('btn-post-send').onclick = () => {
  const input = $('post-input');
  const text = input.value.trim();
  if (!text || !currentUser) return;
  input.value = '';
  posts.push({ author: currentUser, content: text });
  savePosts();
  renderPosts();
};

$('btn-send').onclick = async () => {
  const input = $('msg-input');
  const text = input.value.trim();
  if (!text || !currentChat || !client) return;
  input.value = '';
  try {
    const msg = client.chatManager.createTextMessage({
      to: currentChat.id,
      chatType: currentChat.type,
      content: text
    });
    await client.chatManager.sendMessage(msg);
    renderMessage(currentUser, text, true);
  } catch (e) {
    alert('发送失败：' + (e.message || JSON.stringify(e)));
  }
};

$('msg-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') $('btn-send').click();
});
