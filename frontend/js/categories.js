const loadCategories = async () => {
  const list = document.getElementById('categories-list');
  const categories = await api.get('/categories');
  list.innerHTML = '';
  categories.forEach(cat => {
    const li = document.createElement('li');
    li.className = 'category-item';
    li.innerHTML = `
      <span class="cat-color-dot" style="background:${cat.color}"></span>
      <span class="cat-name">${cat.name}</span>
      <button onclick="deleteCategory(${cat.id})">Delete</button>
    `;
    list.appendChild(li);
  });
};

window.deleteCategory = async (id) => {
  if (!confirm('Delete this category?')) return;
  await api.delete(`/categories/${id}`);
  await loadCategories();
};

document.addEventListener('DOMContentLoaded', async () => {
  checkAuth();

  document.getElementById('category-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    await api.post('/categories', {
      name: document.getElementById('cat-name').value,
      color: document.getElementById('cat-color').value,
    });
    document.getElementById('category-form').reset();
    await loadCategories();
  });

  await loadCategories();
});
