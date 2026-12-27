// Injects a quick-launch button on Steam's wishlist page
(() => {
  const BTN_ID = 'swl-fast-organizer-btn';
  if (document.getElementById(BTN_ID)) return;

  const api = typeof browser !== 'undefined' ? browser : chrome;

  const btn = document.createElement('button');
  btn.id = BTN_ID;
  btn.type = 'button';
  btn.textContent = '⚡ Quick Organizer';
  Object.assign(btn.style, {
    position: 'fixed',
    right: '24px',
    bottom: '24px',
    zIndex: '99999',
    padding: '12px 18px',
    borderRadius: '10px',
    border: '1px solid rgba(102, 192, 244, 0.45)',
    background: 'linear-gradient(135deg, #1a9fff 0%, #0f6bbd 100%)',
    color: '#ffffff',
    fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
    transition: 'transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease'
  });

  btn.addEventListener('mouseenter', () => {
    btn.style.transform = 'translateY(-2px)';
    btn.style.filter = 'brightness(1.08)';
  });
  btn.addEventListener('mouseleave', () => {
    btn.style.transform = 'translateY(0)';
    btn.style.filter = 'none';
  });
  btn.addEventListener('click', () => {
    api.runtime.sendMessage({ type: 'OPEN_ORGANIZER' });
  });

  document.body.appendChild(btn);
})();
