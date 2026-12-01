// DOM helpers. Data goes in with textContent only (prevents XSS).

const statusBox = document.getElementById('status');
let hideTimer = null;

/** type: loading | success | error */
export function showStatus(message, type) {
  clearTimeout(hideTimer);
  statusBox.textContent = message;
  statusBox.dataset.type = type;
  statusBox.hidden = false;
  if (type === 'success') {
    hideTimer = setTimeout(hideStatus, 3500);
  }
}

export function hideStatus() {
  statusBox.hidden = true;
}

export function showError(error) {
  showStatus(error.message, 'error');
}

/**
 * el('td', { className: 'num' }, '120') creates an element; on* props become event listeners
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

/** Form fields as an object */
export function formValues(form) {
  return Object.fromEntries(new FormData(form));
}

/** "a, b" -> ["a", "b"] */
export function parseTags(text) {
  return String(text || '').split(',').map((t) => t.trim()).filter(Boolean);
}
