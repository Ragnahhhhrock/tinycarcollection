import { mount } from '/viewer.js';
import { carPath, carTitle } from '/paths.js';
import { shareRow } from '/share.js';
const main = document.querySelector('#main');
try { mount(main, JSON.parse(main.dataset.car)); } catch (e) { console.error(e); main.innerHTML = '<p class="empty">The 3D model couldn\'t load. This needs a browser with WebGL.</p>'; }
const c = JSON.parse(main.dataset.car);
main.insertAdjacentHTML('beforeend', `<div class="panel"><h3 class="sharehead">Share this car</h3>${shareRow({ url: location.origin + location.pathname, text: `${carTitle(c)} in 3D`, image: `${location.origin}/models/${c.id}.jpg` })}<div class="stack"><a class="btn" href="${carPath(c, [c])}">See this car's details</a><a class="btn" href="/">See the whole collection</a></div></div>`.replaceAll("car's", 'car’s'));
