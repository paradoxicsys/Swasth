// The ride home. The pictures were painted by code (wobbly lines, brush marks, layered leaves) and saved in
// public/landing/street, so the page only has to move them. Things further away move less. Sizes follow the window's height.

/** `wash` is watercolour, `ink` has outlines and flat colour, `pencil` is shaded with colour pencil. */
const STYLE = document.documentElement.dataset.street!, DIR = `/landing/street${STYLE === 'wash' || STYLE === 'flat' ? '' : `-${STYLE}`}`
const pic = (name: string, left: string, height: number, style = '') => `<img class="bit" src="${DIR}/${name}.webp" alt="" decoding="async" style="left:${left};height:calc(${height} * var(${name === 'bush' ? '--bush' : '--u'}));${style}">`

export const far = () => pic('clouds', '-6vw', 52, 'bottom:calc(26 * var(--u))') + pic('clouds', 'calc(150 * var(--u) - 6vw)', 44, 'bottom:calc(33 * var(--u))') + pic('far', '-4vw', 40, 'opacity:var(--town,1)') + pic('far', 'calc(-4vw + 215 * var(--u))', 40, 'opacity:var(--town,1)')

export const mid = () => [1, 3, 2, 4, 1, 3, 2, 4, 1, 3].map((n, i) => pic(`shop${n}`, `calc(56vw + ${i * 42.3} * var(--u))`, 51 + (i % 3))).join('')

const tree = (left: string, tall: number, kind = 1) => pic(`tree${kind}`, left, tall, 'bottom:calc(-1.5 * var(--u))')
const pole = (left: string) => pic('pole', left, 52, 'bottom:calc(-1 * var(--u))')
export const near = () => tree('2vw', 48) + pic('clinic', 'calc(50vw - 6 * var(--u))', 58, 'bottom:calc(-1.5 * var(--u))') + pole('136vw') + tree('152vw', 50, 2) + pole('196vw') + tree('218vw', 47) + pole('256vw') + tree('calc(320vw - 40 * var(--u))', 50, 2)
  + pic('home', 'calc(370vw - 38.1 * var(--u))', 60, 'bottom:calc(-2 * var(--u))') + tree('calc(370vw + 46 * var(--u))', 46)

export const front = () => ['112vw', '176vw', '262vw', '436vw', '478vw'].map((x) => pic('bush', x, 27)).join('')

/** The auto-rickshaw with its driver and the man, in one picture. Only the wheels turn. */
export const auto = () => `<div class="shade"></div><img src="${DIR}/auto.webp" alt="">${[26.05, 76.75].map((x) => `<img class="tyre" src="${DIR}/tyre.webp" alt="" style="left:${x}%">`).join('')}`
