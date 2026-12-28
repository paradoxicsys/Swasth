// The map of India for "The words change. The exercise doesn't." Every language has its home state, filled with an art of that state.
// The pictures are painted by code in the design folder and saved in public/landing/india. The map is 900 by 790 units.

export interface Stop { id: string; name: string; trial: boolean; art: string; where: string; /** Where he stands, in map units. */ at: [number, number]; /** The state's place on the map: left, top, width and height. */ box?: [number, number, number, number]; words: string }

/** Longitude and latitude to map units, the same way the outlines were made. */
const spot = (lon: number, lat: number): [number, number] => [(lon - 67.6) * Math.cos((22 * Math.PI) / 180) * 32, (37.4 - lat) * 32 * 0.78]

/** One round trip of the country, so that he never crosses it twice. */
export const STOPS: Stop[] = [
  { id: 'en', name: 'English', trial: false, art: '', where: 'Anywhere in India', at: spot(77.6, 23.6), words: 'Right side. 10 times.' },
  { id: 'pa', name: 'Punjabi', trial: true, art: 'Phulkari embroidery', where: 'Punjab', at: spot(75.4, 30.7), box: [181.3, 117, 100.7, 84.2], words: '' },
  { id: 'hi', name: 'Hindi', trial: false, art: 'Chikankari embroidery', where: 'Uttar Pradesh', at: spot(80.7, 26.7), box: [277.5, 169.8, 232.9, 172.9], words: 'दाईं तरफ़। 10 बार।' },
  { id: 'bn', name: 'Bengali', trial: true, art: 'Alpona floor painting', where: 'West Bengal', at: spot(87.9, 23.1), box: [535.6, 249.3, 129.7, 151.2], words: '' },
  { id: 'or', name: 'Odia', trial: true, art: 'Pattachitra painting', where: 'Odisha', at: spot(84.4, 20.3), box: [404.3, 365.2, 190.7, 128.6], words: '' },
  { id: 'te', name: 'Telugu', trial: true, art: 'Kalamkari cloth', where: 'Andhra Pradesh and Telangana', at: spot(78.9, 16.6), box: [266.9, 431.4, 247.4, 192], words: '' },
  { id: 'ta', name: 'Tamil', trial: true, art: 'Kolam floor drawing', where: 'Tamil Nadu', at: spot(78.5, 10.9), box: [251.2, 589.9, 132, 147], words: '' },
  { id: 'ml', name: 'Malayalam', trial: true, art: 'Kerala mural painting', where: 'Kerala', at: spot(76.55, 10.0), box: [210.7, 609.3, 85.4, 122.2], words: '' },
  { id: 'kn', name: 'Kannada', trial: true, art: 'Kasuti embroidery', where: 'Karnataka', at: spot(75.9, 14.4), box: [187.4, 467.8, 143.4, 181.4], words: 'ಬಲಭಾಗ. 10 ಬಾರಿ.' },
  { id: 'mr', name: 'Marathi', trial: true, art: 'Warli painting', where: 'Maharashtra', at: spot(75.6, 19.2), box: [145, 378.6, 254.6, 170.2], words: '' },
  { id: 'gu', name: 'Gujarati', trial: true, art: 'Bandhani tie-dye', where: 'Gujarat', at: spot(71.7, 22.6), box: [9.7, 311.7, 199.3, 124.6], words: '' },
]
/** Where each language's own name is written on the map. Small states have it in the sea beside them. */
const LABELS: Record<string, [number, number]> = { pa: [112, 158], hi: [392, 262], bn: [672, 412], or: [492, 432], te: [345, 510], ta: [316, 672], ml: [128, 640], kn: [240, 560], mr: [262, 462], gu: [96, 372] }
/** How many dark copies under a raised state make its side. */
const DEEP = 7
export const map = () => `<div class="sea"></div><div class="map"><img src="/landing/india/india.webp" alt="" loading="lazy">${STOPS.map((s, i) => (s.box ? `<div class="state" data-i="${i}" style="left:${s.box[0] / 9}%;top:${s.box[1] / 7.9}%;width:${s.box[2] / 9}%;height:${s.box[3] / 7.9}%">${`<img src="/landing/india/sh-${s.id}.webp" alt="" loading="lazy">`.repeat(DEEP)}<img src="/landing/india/st-${s.id}.webp" alt="" loading="lazy"></div>` : '')).join('')}${STOPS.map((s, i) => (LABELS[s.id] ? `<img class="own" data-i="${i}" src="/landing/india/lb-${s.id}.webp" alt="" loading="lazy" style="left:${LABELS[s.id]![0] / 9}%;top:${LABELS[s.id]![1] / 7.9}%">` : '')).join('')}${STOPS.map((s, i) => `<button class="pin" type="button" data-i="${i}" aria-label="${s.name}${s.box ? `, ${s.where}` : ''}" style="left:${s.at[0] / 9}%;top:${s.at[1] / 7.9}%"></button>`).join('')}</div>`
/** Lifts a state out of the map by `px`. The dark copies fill the gap under it. A state he has been to keeps its art, more quietly. */
export function raise(el: HTMLElement, up: number, px: number, been: boolean) {
  el.classList.toggle('up', up > 0.004); el.classList.toggle('been', been)
  // The state fades as one piece, so that the dark copies never show through it.
  el.style.opacity = been ? (0.5 + 0.5 * up).toFixed(3) : Math.min(1, up * 3).toFixed(3)
  if (up <= 0.004) return
  const kids = el.children as HTMLCollectionOf<HTMLElement>
  for (let i = 0; i < kids.length; i++) kids[i]!.style.transform = `translate3d(0,${(-px * up * (i / DEEP)).toFixed(2)}px,0) scale(${(1 + 0.05 * up * (i / DEEP)).toFixed(4)})`
}
