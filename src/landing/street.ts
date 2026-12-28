// The ride home. The pictures were painted by code (wobbly lines, brush marks, layered leaves) and saved in
// public/landing/street, so the page only has to move them. Things further away move less. Sizes follow the window's height.

/** `wash` is watercolour, `ink` has outlines and flat colour, `pencil` is shaded with colour pencil. */
const STYLE = document.documentElement.dataset.street!, DIR = `/landing/street${STYLE === 'wash' || STYLE === 'flat' ? '' : `-${STYLE}`}`
const pic = (name: string, left: string, height: number, style = '') => `<img class="bit" src="${DIR}/${name}.webp" alt="" decoding="async" style="left:${left};height:${height}vh;${style}">`

export const far = () => pic('clouds', '-6vw', 52, 'bottom:26vh') + pic('clouds', 'calc(150vh - 6vw)', 44, 'bottom:33vh') + pic('far', '-4vw', 40, 'opacity:var(--town,1)') + pic('far', 'calc(-4vw + 215vh)', 40, 'opacity:var(--town,1)')

export const mid = () => [1, 3, 2, 4, 1, 3, 2, 4].map((n, i) => pic(`shop${n}`, `calc(56vw + ${i * 42.3}vh)`, 51 + (i % 3))).join('')

const tree = (left: string, tall: number, kind = 1) => pic(`tree${kind}`, left, tall, 'bottom:-1.5vh')
const pole = (left: string) => pic('pole', left, 52, 'bottom:-1vh')
export const near = () => tree('2vw', 48) + pic('clinic', 'calc(50vw - 6vh)', 58, 'bottom:-1.5vh') + pole('136vw') + tree('152vw', 50, 2) + pole('196vw') + tree('218vw', 47) + pole('256vw') + tree('calc(320vw - 40vh)', 50, 2)
  + pic('home', 'calc(370vw - 38.1vh)', 60, 'bottom:-2vh') + tree('calc(370vw + 46vh)', 46)

export const front = () => ['112vw', '176vw', '262vw', '436vw', '478vw'].map((x) => pic('bush', x, 27)).join('')

/** The auto-rickshaw with its driver and the man, in one picture. Only the wheels turn. */
export const auto = () => `<div class="shade"></div><img src="${DIR}/auto.webp" alt="">${[26.05, 76.75].map((x) => `<img class="tyre" src="${DIR}/tyre.webp" alt="" style="left:${x}%">`).join('')}`
