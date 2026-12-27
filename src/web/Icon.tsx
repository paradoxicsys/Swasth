const PATHS = {
  close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5.5v13M5.5 12h13', expand: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5', shrink: 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5', check: 'M5 12.5l4.5 4.5L19 7.5', skip: 'M6 6l7 6-7 6zM17 6v12', stop: 'M12 6v7M12 17.2v.3', pause: 'M9 7v10M15 7v10', wait: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l2.5 1.5', eye: 'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6zM12 9.8a2.2 2.2 0 100 4.4 2.2 2.2 0 000-4.4z',
  camera: 'M4 8h3l1.5-2h7L17 8h3v11H4zM12 10.5a3 3 0 100 6 3 3 0 000-6z', pen: 'M5 19l1-4L16 5l3 3L9 18z', shield: 'M12 4l7 2.5v5c0 4-3 7-7 8.5-4-1.5-7-4.5-7-8.5v-5z', mic: 'M12 4a2.5 2.5 0 00-2.5 2.5v5a2.5 2.5 0 005 0v-5A2.5 2.5 0 0012 4zM6.5 11.5a5.5 5.5 0 0011 0M12 17v3', sheet: 'M7 4h10v16H7zM10 9h4M10 13h4',
}
export type IconName = keyof typeof PATHS
/** Decoration beside words that already say the same thing. */
export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>
)
