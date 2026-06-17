let sidebarTask = null;

const openSidebar = (task) => {
  sidebarTask = task;
  document.getElementById('sidebar-title').textContent = task.title;
  document.getElementById('sidebar-description').textContent = task.description || '';
  document.getElementById('sidebar-status').textContent = task.status.replace('_', ' ');
  document.getElementById('sidebar-priority').textContent = task.priority;
  document.getElementById('sidebar-due').textContent = task.due_date ? task.due_date.slice(0, 10) : '';
  loadSubtasks();
  loadComments();
  document.getElementById('sidebar').classList.add('open');
};

const closeSidebar = () => {
  document.getElementById('sidebar').classList.remove('open');
  sidebarTask = null;
};

const loadSubtasks = async () => {
  if (!sidebarTask) return;
  const subtasks = await api.get(`/tasks/${sidebarTask.id}/subtasks`);
  if (Array.isArray(subtasks)) renderSubtasks(subtasks);
};

const renderSubtasks = (subtasks) => {
  const total = subtasks.length;
  const done  = subtasks.filter(s => s.status === 'done').length;

  document.getElementById('subtask-progress-label').textContent = total > 0 ? `${done}/${total}` : '';
  document.getElementById('subtask-progress-bar').style.width =
    total > 0 ? `${Math.round(done / total * 100)}%` : '0%';

  const list = document.getElementById('subtask-list');
  list.innerHTML = '';

  subtasks.forEach(s => {
    const li = document.createElement('li');
    li.className = 'subtask-item';
    li.dataset.id = s.id;
    li.draggable = true;
    li.innerHTML = `
      <span class="subtask-drag-handle">⠿</span>
      <input type="checkbox" class="subtask-checkbox" ${s.status === 'done' ? 'checked' : ''}>
      <span class="subtask-title ${s.status === 'done' ? 'done' : ''}"></span>
      <button class="subtask-delete" title="Delete">&times;</button>
    `;

    li.querySelector('.subtask-title').textContent = s.title;
    li.querySelector('.subtask-checkbox').addEventListener('change', async (e) => {
      await api.put(`/tasks/${sidebarTask.id}/subtasks/${s.id}`, {
        status: e.target.checked ? 'done' : 'todo',
      });
      await loadSubtasks();
      loadTasks();
    });

    li.querySelector('.subtask-delete').addEventListener('click', async () => {
      await api.delete(`/tasks/${sidebarTask.id}/subtasks/${s.id}`);
      await loadSubtasks();
      loadTasks();
    });

    li.addEventListener('dragstart', () => li.classList.add('dragging'));
    li.addEventListener('dragend', async () => {
      li.classList.remove('dragging');
      const items = [...list.querySelectorAll('.subtask-item')];
      await api.put(
        `/tasks/${sidebarTask.id}/subtasks/reorder`,
        items.map((el, i) => ({ id: Number(el.dataset.id), position: i }))
      );
    });
    li.addEventListener('dragover', (e) => {
      e.preventDefault();
      const dragging = list.querySelector('.dragging');
      if (!dragging || dragging === li) return;
      const { top, height } = li.getBoundingClientRect();
      list.insertBefore(dragging, e.clientY < top + height / 2 ? li : li.nextSibling);
    });

    list.appendChild(li);
  });
};

const loadComments = async () => {
  if (!sidebarTask) return;
  const comments = await api.get(`/tasks/${sidebarTask.id}/comments`);
  if (Array.isArray(comments)) renderComments(comments);
};

const getUserId = () => {
  const token = localStorage.getItem('token');
  if (!token) return null;
  try { return JSON.parse(atob(token.split('.')[1])).userId; }
  catch { return null; }
};

const formatTimeAgo = (date) => {
  const diff  = Date.now() - date.getTime();
  const mins  = Math.floor(diff / 60000);
  if (mins < 1)  return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
};

const renderComments = (comments) => {
  const list = document.getElementById('comment-list');
  list.innerHTML = '';
  const myId = getUserId();

  comments.forEach(c => {
    const isOwn    = c.user_id === myId;
    const isEdited = c.created_at !== c.updated_at;
    const div = document.createElement('div');
    div.className = 'comment-item';
    div.innerHTML = `
      <div class="comment-meta">
        <span>${isOwn ? 'You' : 'User #' + c.user_id}</span>
        <span>·</span>
        <span>${formatTimeAgo(new Date(c.created_at))}</span>
        ${isEdited ? '<span class="comment-edited">(edited)</span>' : ''}
        ${isOwn ? `<div class="comment-actions">
          <button class="comment-action-btn comment-edit-btn" title="Edit">✎</button>
          <button class="comment-action-btn comment-delete-btn" title="Delete">✕</button>
        </div>` : ''}
      </div>
      <div class="comment-body">${DOMPurify.sanitize(marked.parse(c.body))}</div>
    `;

    if (isOwn) {
      div.querySelector('.comment-edit-btn').addEventListener('click', () => startEditComment(div, c));
      div.querySelector('.comment-delete-btn').addEventListener('click', async () => {
        if (!confirm('Delete this comment?')) return;
        await api.delete(`/tasks/${sidebarTask.id}/comments/${c.id}`);
        loadComments();
      });
    }
    list.appendChild(div);
  });
};

const startEditComment = (div, comment) => {
  div.innerHTML = `
    <div class="comment-edit-wrap">
      <textarea></textarea>
      <div class="comment-edit-actions">
        <button class="comment-save-btn">Save</button>
        <button class="comment-cancel-btn" type="button">Cancel</button>
      </div>
    </div>
  `;
  div.querySelector('textarea').value = comment.body;
  div.querySelector('.comment-save-btn').addEventListener('click', async () => {
    const body = div.querySelector('textarea').value.trim();
    if (!body) return;
    await api.put(`/tasks/${sidebarTask.id}/comments/${comment.id}`, { body });
    loadComments();
  });
  div.querySelector('.comment-cancel-btn').addEventListener('click', () => loadComments());
};

window.openSidebar  = openSidebar;
window.closeSidebar = closeSidebar;

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('sidebar-close').addEventListener('click', closeSidebar);

  document.getElementById('sidebar-edit-btn').addEventListener('click', () => {
    if (sidebarTask) openModal(sidebarTask);
  });

  document.getElementById('subtask-add-btn').addEventListener('click', () => {
    document.getElementById('subtask-new-wrap').style.display = 'flex';
    document.getElementById('subtask-new-input').focus();
  });

  document.getElementById('subtask-new-save').addEventListener('click', async () => {
    const title = document.getElementById('subtask-new-input').value.trim();
    if (!title || !sidebarTask) return;
    await api.post(`/tasks/${sidebarTask.id}/subtasks`, { title });
    document.getElementById('subtask-new-input').value = '';
    document.getElementById('subtask-new-wrap').style.display = 'none';
    await loadSubtasks();
    loadTasks();
  });

  document.getElementById('subtask-new-cancel').addEventListener('click', () => {
    document.getElementById('subtask-new-input').value = '';
    document.getElementById('subtask-new-wrap').style.display = 'none';
  });

  document.getElementById('subtask-new-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter')  document.getElementById('subtask-new-save').click();
    if (e.key === 'Escape') document.getElementById('subtask-new-cancel').click();
  });

  document.getElementById('comment-add-btn').addEventListener('click', () => {
    document.getElementById('comment-new-wrap').style.display = 'block';
    document.getElementById('comment-new-input').focus();
  });

  document.getElementById('comment-new-save').addEventListener('click', async () => {
    const body = document.getElementById('comment-new-input').value.trim();
    if (!body || !sidebarTask) return;
    await api.post(`/tasks/${sidebarTask.id}/comments`, { body });
    document.getElementById('comment-new-input').value = '';
    document.getElementById('comment-new-wrap').style.display = 'none';
    loadComments();
  });

  document.getElementById('comment-new-cancel').addEventListener('click', () => {
    document.getElementById('comment-new-input').value = '';
    document.getElementById('comment-new-wrap').style.display = 'none';
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.getElementById('sidebar').classList.contains('open')) {
      closeSidebar();
    }
  });
});
