const checkAuth = () => {
  if (!localStorage.getItem('token')) {
    window.location.href = '/login.html';
  }
};

const logout = () => {
  localStorage.removeItem('token');
  window.location.href = '/login.html';
};

window.checkAuth = checkAuth;
window.logout = logout;
