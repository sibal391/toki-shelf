export function showToast(msg: string, type: 'default' | 'success' | 'error' = 'default'): void {
  if (typeof document === 'undefined' || !document.body) return;
  let container = document.getElementById('toki-toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toki-toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `toki-toast ${type}`;
  toast.textContent = msg;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('hiding');
    setTimeout(() => toast.remove(), 200);
  }, 2500);
}
