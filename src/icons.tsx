import type { ReactNode } from 'react';

const paths: Record<string, ReactNode> = {
  book: <><path d="M12 6c-2.7-2-5.8-2.5-9-1.5v14c3.2-1 6.3-.5 9 1.5 2.7-2 5.8-2.5 9-1.5v-14C17.8 3.5 14.7 4 12 6Z"/><path d="M12 6v14M6 8l3 .6m-3 3 3 .6m6-3.6 3-.6m-3 4.2 3-.6"/></>,
  moon: <path d="M20.6 14.3A8.7 8.7 0 0 1 9.7 3.4 8.7 8.7 0 1 0 20.6 14.3Z"/>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19m0-14-1.4 1.4M6.4 17.6 5 19"/></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/></>,
  bolt: <path d="m13 2-9 12h7l-1 8 10-12h-7l1-8Z"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  target: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>,
  circle: <><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></>,
  bookmark: <path d="M6 4h12v16l-6-4-6 4V4Z"/>,
  undo: <><path d="M4 11a8 8 0 1 1 1 7M4 5v6h6"/><path d="M12 8v4l3 2"/></>,
  list: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>,
  pen: <><path d="m4 16 12-12 4 4L8 20l-5 1 1-5Zm10-10 4 4"/></>,
  quote: <path d="M11 6H6l-2 6v5h6v-5H6m14-6h-5l-2 6v5h6v-5h-4"/>,
  mountain: <><path d="m2 19 6-10 4 6 4-10 6 14H2Z"/><path d="m14 10 2 1 2-1"/></>,
  eye: <><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/></>,
  playlist: <><path d="M4 6h16M4 11h16M4 16h9m3-1 4 3-4 3v-6Z"/></>,
  home: <><path d="m3 11 9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
};

export function Icon({ name, size = 22 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
