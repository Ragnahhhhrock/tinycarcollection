import { mount } from '/viewer.js';
const main = document.querySelector('#main');
try { mount(main, JSON.parse(main.dataset.car)); } catch (e) { console.error(e); main.innerHTML = '<p class="empty">The 3D model couldn\'t load. This needs a browser with WebGL.</p>'; }
main.insertAdjacentHTML('beforeend', '<div class="panel"><a class="btn" href="/">See the whole collection</a></div>');
