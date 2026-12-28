// The ride home, drawn in layers. Things further away move less. All sizes are in units of the window's height.

const seeded = (n: number) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646
const block = (left: string, height: number, box: string, body: string, style = '') => `<svg class="bit" viewBox="${box}" style="left:${left};height:${height}vh;${style}">${body}</svg>`

/** Flats a long way off: water tanks, a temple tower, a few lit windows. */
export function far() {
  const r = seeded(41)
  let s = ''
  for (let x = 0; x < 2600;) {
    const w = 60 + r() * 70, h = 110 + r() * 170, y = 330 - h
    s += `<path d="M${x} 330V${y}h${w}v${h}z" fill="var(--far${r() > 0.5 ? '1' : '2'})"/>`
    if (r() > 0.5) s += `<path d="M${x + w * 0.2} ${y}v-14h${w * 0.32}v14z" fill="var(--far1)"/>`
    for (let i = 0; i < 9; i++) if (r() > 0.45) s += `<path d="M${x + 10 + (i % 3) * (w / 3.4)} ${y + 18 + Math.floor(i / 3) * 34}h${w / 7}v14h-${w / 7}z" fill="var(--glow)" opacity=".65"/>`
    x += w + (r() > 0.75 ? 40 : 5)
  }
  return `<svg class="bit" viewBox="0 0 2600 330" preserveAspectRatio="xMinYMax slice" style="left:0;height:46vh">${s}</svg>`
}

const window_ = (x: number, y: number, w = 44, h = 58) => `<path d="M${x} ${y}h${w}v${h}h-${w}z" fill="var(--pane)"/><path d="M${x + w / 2} ${y}v${h}M${x} ${y + h * 0.42}h${w}" stroke="var(--frame)" stroke-width="4"/><path d="M${x - 6} ${y + h}h${w + 12}v7h-${w + 12}z" fill="var(--frame)"/>`
const balcony = (x: number, y: number) => `${window_(x + 12, y - 62, 52, 62)}<path d="M${x} ${y}h78v5h-78zM${x} ${y - 28}h78v4h-78z" fill="var(--frame)"/>${[...Array(9)].map((_, i) => `<path d="M${x + 3 + i * 9} ${y - 26}v26" stroke="var(--frame)" stroke-width="2.5"/>`).join('')}`
const cloth = (x: number, y: number) => `<path d="M${x} ${y}q55 16 110 0" stroke="var(--frame)" stroke-width="2" fill="none"/><path d="M${x + 14} ${y + 4}h20l3 34h-26zM${x + 44} ${y + 8}h24v28h-24zM${x + 78} ${y + 5}h17v42h-17z" fill="var(--cloth)"/>`
const shop = (wall: string, sign: string, seed: number) => `<path d="M0 420V60h340v360z" fill="var(--${wall})"/><path d="M0 60h340v-12H0z" fill="var(--frame)"/>${balcony(30, 200)}${seed % 2 ? balcony(210, 200) : window_(226, 128)}${cloth(128, 118 + seed * 6)}
  <path d="M18 236h304v34H18z" fill="var(--${sign})"/><path d="M34 420V278h180v142z" fill="var(--inside)"/><path d="M26 270h196l12 30H14z" fill="var(--awn)"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${34 + i * 40} 270h20l2 30h-24z" fill="var(--awn2)"/>`).join('')}
  ${[0, 1, 2, 3].map((i) => `<circle cx="${62 + i * 42}" cy="${388 - (i % 2) * 8}" r="17" fill="var(--fruit${(i % 3) + 1})"/>`).join('')}<path d="M34 392h180v28H34z" fill="var(--frame)"/><path d="M240 420V292h66v128z" fill="var(--${sign})"/>`

export function mid() {
  let s = ''
  ;[['wall1', 'sign1'], ['wall2', 'sign2'], ['wall3', 'sign3'], ['wall1', 'sign2'], ['wall2', 'sign1'], ['wall3', 'sign2'], ['wall1', 'sign3']].forEach(([a, b], i) => { s += block(`calc(56vw + ${i * 54}vh)`, 48 - (i % 3) * 4, '0 40 340 380', shop(a!, b!, i)) })
  return s
}

const tree = (left: string, tall = 40) => block(left, tall, '0 0 220 300', '<path d="M104 300q2-90-4-140l22 0q-6 60 2 140z" fill="var(--trunk)"/><path d="M110 12c60-6 96 40 82 82 24 34-6 84-56 78-26 26-84 14-92-22C2 138-2 82 34 64 38 30 74 8 110 12z" fill="var(--leaf)"/><path d="M118 34c40 0 60 30 50 56-30-16-52-24-94-16 4-24 20-40 44-40z" fill="var(--leaf2)"/>')
const pole = (left: string) => block(left, 58, '0 0 120 420', '<path d="M56 0h8v420h-8z" fill="var(--pole)"/><path d="M14 40h92v7H14zM24 66h72v6H24z" fill="var(--pole)"/>')

export function near() {
  const clinic = `<path d="M0 460V70h560v390z" fill="var(--clinic)"/><path d="M-8 70h576V52H-8z" fill="var(--frame)"/><path d="M34 92h492v52H34z" fill="var(--board)"/><text x="280" y="130" text-anchor="middle" font-size="35" fill="var(--boardink)" font-family="Instrument Serif">Physiotherapy clinic</text>
    <path d="M320 460V262a84 84 0 0 1 168 0v198z" fill="var(--inside2)"/><path d="M320 460V262a84 84 0 0 1 168 0v198" fill="none" stroke="var(--frame)" stroke-width="9"/>${window_(60, 196, 96, 112)}${window_(186, 196, 96, 112)}<path d="M52 330h238v14H52z" fill="var(--frame)"/><path d="M70 330q-6-34 14-40 4 18 0 40zM110 330q2-30 22-34-2 20-8 34zM218 330q-4-36 18-40 4 20-2 40z" fill="var(--leaf)"/>
    <image href="/landing/physio.webp" x="322" y="246" width="164" height="214" preserveAspectRatio="xMidYMax meet"/><path d="M306 460h196v10H306z" fill="var(--frame)"/>`
  const home = `<path d="M0 460V120L300 22l300 98v340z" fill="var(--home)"/><path d="M-22 128L300 18l322 110v-24L300-10-22 104z" fill="var(--roof)"/>${window_(58, 218, 104, 112)}${window_(438, 218, 104, 112)}<path d="M40 342h140v16H40zM420 342h140v16H420z" fill="var(--frame)"/><path d="M58 342q-8-34 16-42 6 20 0 42zM104 342q0-30 24-36-2 22-10 36zM462 342q-6-34 16-40 6 20 0 40z" fill="var(--leaf)"/>
    <path d="M222 460V250a78 78 0 0 1 156 0v210z" fill="var(--room)"/><path d="M222 460V250a78 78 0 0 1 156 0v210" fill="none" stroke="var(--frame)" stroke-width="10"/><path d="M216 196q84-46 168 0" fill="none" stroke="var(--leaf)" stroke-width="5"/>${[...Array(11)].map((_, i) => `<circle cx="${222 + i * 15.6}" cy="${193 - Math.sin((i / 10) * Math.PI) * 21}" r="7.5" fill="var(--fruit${(i % 2) + 1})"/>`).join('')}<path d="M196 460h208v12H196z" fill="var(--frame)"/>`
  return tree('6vw', 34) + block('calc(50vw - 6vh)', 58, '-8 40 576 430', clinic) + pole('130vw') + tree('152vw', 44) + pole('190vw') + tree('214vw', 38) + pole('250vw') + tree('calc(320vw - 34vh)', 42)
    + block('calc(370vw - 40.5vh)', 62, '-30 -14 660 486', home, 'width:81vh')
}
export const front = () => ['112vw', '176vw', '350vw', '436vw', '478vw'].map((x) => block(x, 30, '0 0 300 200', '<path d="M0 200q10-120 60-150 6 60-10 150zM60 200q0-150 70-190 10 90-26 190zM120 200q30-130 100-150-6 90-50 150zM30 200q-20-70-30-90 40 10 60 90z" fill="var(--leaf3)"/>', 'filter:blur(3px)')).join('')

/** An auto-rickshaw with its rider. The rider is a picture of the same 3D person. */
export const auto = () => `<svg viewBox="0 0 460 330"><ellipse cx="222" cy="306" rx="196" ry="13" fill="#0003"/>
  <path d="M62 214V92h226v122z" fill="var(--inside)"/><path d="M74 214v-54q0-14 16-14h12v68z" fill="var(--seat)"/><path d="M74 196h112v22H74z" fill="var(--seat)"/>
  <image href="/landing/rider.webp" x="82" y="105" width="131" height="150"/>
  <path d="M250 214v-46h10l6 46z" fill="var(--seat)"/>
  <path d="M46 214h196l12 34H46z" fill="var(--auto)"/><path d="M288 214l-16-126h14q26 6 40 36l22 62q38 8 42 62H254l-4-34z" fill="var(--auto)"/><path d="M296 104q18 8 28 32l14 40h-34z" fill="var(--pane)"/>
  <path d="M40 98Q44 34 104 30h172q32 2 50 46l12 26-22 4q-10-14-24-14H62v8z" fill="var(--hood)"/><path d="M56 82q12-30 50-34h166q24 2 38 30z" fill="#fff" opacity=".16"/>
  <path d="M62 98h7v120h-7zM240 96h7v122h-7z" fill="var(--frame)"/><path d="M36 244h350q8 0 8 10v10H36z" fill="var(--hood)"/><circle cx="384" cy="222" r="11" fill="#fff6d2"/><path d="M394 214l70-20v52l-70-14z" fill="url(#beam)"/><defs><linearGradient id="beam"><stop stop-color="#fff3c4" stop-opacity=".55"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></linearGradient></defs>
  ${[[112, 268], [330, 268]].map(([x, y]) => `<path d="M${x! - 46} ${y}a46 46 0 0 1 92 0z" fill="var(--auto2)"/><g class="tyre" style="transform-origin:${x}px ${y}px"><circle cx="${x}" cy="${y}" r="36" fill="#1d1520"/><circle cx="${x}" cy="${y}" r="18" fill="#d9d4cf"/><circle cx="${x}" cy="${y}" r="7" fill="#6b6470"/><path d="M${x} ${y! - 17}v34M${x! - 17} ${y}h34" stroke="#8a838c" stroke-width="4"/></g>`).join('')}</svg>`
