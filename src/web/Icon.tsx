const PATHS = {
  around: 'M19.5 9.500C18 7 15.200 5.500 12 5.500c-4.700 0-8.500 2.900-8.500 6.500s3.800 6.500 8.500 6.500c2.600 0 5-.9 6.500-2.300M20 5v4.700h-4.700',
  bin: 'M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7M10.300 10.500v5.500M13.700 10.500v5.500',
  globe: 'M12 4a8 8 0 100 16 8 8 0 000-16zM4 12h16M12 4c2.4 2.2 3.5 4.9 3.5 8s-1.1 5.8-3.5 8c-2.4-2.2-3.5-4.9-3.5-8S9.600 6.200 12 4z', down: 'M7 10l5 5 5-5',
  person: 'M12 4.5a3.75 3.75 0 100 7.5 3.75 3.75 0 000-7.5zM5 20c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5', back: 'M14.5 5.5L8 12l6.5 6.5', close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5.5v13M5.5 12h13', check: 'M5 12.5l4.5 4.5L19 7.5', skip: 'M6 6l7 6-7 6zM17 6v12', stop: 'M12 6v7M12 17.2v.3', pause: 'M9 7v10M15 7v10', wait: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l2.5 1.5', eye: 'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6zM12 9.8a2.2 2.2 0 100 4.4 2.2 2.2 0 000-4.4z',
  camera: 'M4 8h3l1.5-2h7L17 8h3v11H4zM12 10.5a3 3 0 100 6 3 3 0 000-6z', pen: 'M5 19l1-4L16 5l3 3L9 18z', shield: 'M12 4l7 2.5v5c0 4-3 7-7 8.5-4-1.5-7-4.5-7-8.5v-5z', mic: 'M12 4a2.5 2.5 0 00-2.5 2.5v5a2.5 2.5 0 005 0v-5A2.5 2.5 0 0012 4zM6.5 11.5a5.5 5.5 0 0011 0M12 17v3', sheet: 'M7 4h10v16H7zM10 9h4M10 13h4',
}
export type IconName = keyof typeof PATHS
/** Decoration beside words that already say the same thing. */
export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>
)
