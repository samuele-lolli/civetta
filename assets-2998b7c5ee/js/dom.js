// Building the page. Content always enters as text, never as HTML.
import { NAME } from './format.js';

/** Creates an element. "onClick" adds a listener; links that are neither https nor internal lose their address. */
export function el(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === null || value === false) continue;
    if (name === 'onClick') element.addEventListener('click', value);
    else if (name === 'href' && !/^(https:\/\/|#)/.test(value)) continue;
    else element.setAttribute(name, value === true ? '' : value);
  }
  const present = children.flat(9).filter(child => child || child === 0);
  element.append(...present.map(child => (child instanceof Node ? child : String(child))));
  return element;
}

export const app = document.getElementById('app');
export const setTitle = title => (document.title = title ? `${title} · ${NAME}` : NAME);

/** A link that leaves Civetta. */
export const externalLink = (href, attributes, ...children) =>
  el('a', { ...attributes, href, target: '_blank', rel: 'noopener noreferrer' }, children);

const ICONS = {
  today: 'M7.5 7.5a4.5 4.5 0 1 0 .01 0M16.5 7.5a4.5 4.5 0 1 0 .01 0M7.5 11.9h.01M16.5 11.9h.01M10.4 16.6h3.2L12 19.6z',
  archive: 'M3 5h18v4H3zM5 9v10h14V9M10 13h4',
  admin: 'M3 7h9M18 7h3M12 4.5h6v5h-6zM3 17h3M12 17h9M6 14.5h6v5H6z',
  guide: 'M5 3.5h10l4 4v13H5zM9 11h6M9 15h6',
  bookmark: 'M6 3.5h12v17l-6-4.6-6 4.6z',
};
export const icon = name => {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  const path = document.createElementNS(namespace, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
};

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
export const scrollBehavior = () => (reducedMotion.matches ? 'auto' : 'smooth');
