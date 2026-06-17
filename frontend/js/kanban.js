let categories = [];
let editingTask = null;
let draggedId = null;

const isOverdue = (task) =>
  task.due_date && task.status !== 'done' && new Date(task.due_date) < new Date();

const renderCard = (task) => {
  const card = document.createElement('div');
  card.className = `card card-priority-${task.priority}`;
  card.draggable = true;
  card.dataset.id = task.id;

  const categoryHtml = task.category_name
    ? `<span class="category-badge" style="background:${task.category_color}">${task.category_name}</span>`
    : '';

  const dueDateHtml = task.due_date
    ? `<span class="due-date ${isOverdue(task) ? 'overdue' : ''}">${task.due_date.slice(0, 10)}</span>`
    : '';

  card.innerHTML = `
    <div class="card-header">
      <span class="priority priority-${task.priority}">${task.priority}</span>
      ${categoryHtml}
    </div>
    <div class="card-title">${task.title}</div>
    ${task.description ? `<div class="card-desc">${task.description}</div>` : ''}
    <div class="card-footer">${dueDateHtml}</div>
  `;

  card.addEventListener('click', () => openModal(task));
  card.addEventListener('dragstart', () => {
    draggedId = card.dataset.id;
    card.classList.add('dragging');
  });
  card.addEventListener('dragend', () => card.classList.remove('dragging'));

  return card;
};

const renderBoard = (tasks) => {
  ['todo', 'in_progress', 'done'].forEach(status => {
    const col = document.getElementById(`col-${status}`);
    col.innerHTML = '';
    const statusTasks = tasks.filter(t => t.status === status);
    statusTasks.forEach(t => col.appendChild(renderCard(t)));
    const countEl = document.getElementById(`count-${status}`);
    if (countEl) countEl.textContent = statusTasks.length;
  });
};

const loadTasks = async () => {
  const status = document.getElementById('filter-status').value;
  const category = document.getElementById('filter-category').value;
  const priority = document.getElementById('filter-priority').value;

  const params = new URLSearchParams();
  if (status)   params.set('status', status);
  if (category) params.set('category_id', category);
  if (priority) params.set('priority', priority);

  const tasks = await api.get('/tasks?' + params.toString());
  if (tasks) renderBoard(tasks);
};

const openModal = (task = null) => {
  editingTask = task;
  document.getElementById('modal-title').textContent = task ? 'Edit Task' : 'New Task';
  document.getElementById('task-form').reset();

  const catSel = document.getElementById('form-category');
  catSel.innerHTML = '<option value="">No category</option>';
  categories.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name;
    catSel.appendChild(opt);
  });

  if (task) {
    document.getElementById('form-title').value       = task.title;
    document.getElementById('form-description').value = task.description || '';
    document.getElementById('form-status').value      = task.status;
    document.getElementById('form-priority').value    = task.priority;
    document.getElementById('form-due-date').value    = task.due_date ? task.due_date.slice(0, 10) : '';
    document.getElementById('form-category').value    = task.category_id || '';
    document.getElementById('modal-delete').style.display = 'inline-block';
  } else {
    document.getElementById('modal-delete').style.display = 'none';
  }

  document.getElementById('task-modal').classList.add('open');
};

const closeModal = () => {
  document.getElementById('task-modal').classList.remove('open');
  editingTask = null;
};

const setupDropZones = () => {
  document.querySelectorAll('.column-body').forEach(col => {
    col.addEventListener('dragover', (e) => {
      e.preventDefault();
      col.classList.add('drag-over');
    });
    col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
    col.addEventListener('drop', async (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      if (!draggedId) return;
      const newStatus = col.dataset.status;
      const result = await api.put(`/tasks/${draggedId}/status`, { status: newStatus });
      if (result !== null) await loadTasks();
    });
  });
};

document.addEventListener('DOMContentLoaded', async () => {
  checkAuth();

  categories = await api.get('/categories');
  if (!categories) return;

  const catFilter = document.getElementById('filter-category');
  categories.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name;
    catFilter.appendChild(opt);
  });

  await loadTasks();
  setupDropZones();

  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('task-modal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });

  document.getElementById('task-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
      title:       document.getElementById('form-title').value,
      description: document.getElementById('form-description').value || null,
      status:      document.getElementById('form-status').value,
      priority:    document.getElementById('form-priority').value,
      due_date:    document.getElementById('form-due-date').value || null,
      category_id: document.getElementById('form-category').value || null,
    };
    if (editingTask) {
      await api.put(`/tasks/${editingTask.id}`, data);
    } else {
      await api.post('/tasks', data);
    }
    closeModal();
    await loadTasks();
  });

  document.getElementById('modal-delete').addEventListener('click', async () => {
    if (!editingTask || !confirm('Delete this task?')) return;
    await api.delete(`/tasks/${editingTask.id}`);
    closeModal();
    await loadTasks();
  });

  document.querySelectorAll('.add-task-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      openModal();
      document.getElementById('form-status').value = btn.dataset.status;
    });
  });

  ['filter-status', 'filter-category', 'filter-priority'].forEach(id => {
    document.getElementById(id).addEventListener('change', loadTasks);
  });
});
