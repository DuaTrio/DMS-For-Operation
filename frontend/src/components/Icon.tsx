/** Ikon garis satu set, 24x24, mengikuti warna teks. */
const PATHS = {
  doclines: <><path d="M10 3h9v18H5V8zM10 3v5H5M8.5 11.5h7M8.5 14.5h7M8.5 17.5h7"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.01"/></>,
  building: <><path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 10h4a1 1 0 0 1 1 1v10M2.5 21h19M8 8h3M8 12h3M8 16h3"/></>,
  upload: <><path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></>,
  history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3.5 2"/></>,
  file: <><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zm0 0v5h5M9 13h6m-6 4h4"/></>,
  hash: <><path d="M4 9h16M4 15h16M10 3 8 21m8-18-2 18"/></>,
  folder: <><path d="M3 6a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/></>,
  users: <><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-3.5 3-5.5 6.5-5.500s6 2 6.5 5.500M16 4.800a3.5 3.5 0 0 1 0 6.400M18 15c2 .8 3.2 2.5 3.5 5"/></>,
  search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
  x: <><path d="M6 6l12 12M18 6 6 18"/></>,
  check: <><path d="m5 12.5 4.5 4.500L19 7"/></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="1.5"/><path d="M3.5 10h17M8 3v4m8-4v4"/></>,
  down: <><path d="m6 9 6 6 6-6"/></>,
  left: <><path d="m15 6-6 6 6 6"/></>,
  right: <><path d="m9 6 6 6-6 6"/></>,
  dots: <><path d="M12 5h.01M12 12h.01M12 19h.01" strokeWidth="2.6"/></>,
  download: <><path d="M12 4v12m0 0 5-5m-5 5-5-5M4 20h16"/></>,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></>,
  trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/></>,
  alert: <><path d="M12 4 2.8 19.500h18.400zM12 10v4m0 3h.01"/></>,
  stop: <><circle cx="12" cy="12" r="8.5"/><path d="M12 8v5m0 3h.01"/></>,
  ok: <><circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.3 2.4 2.4 4.6-5"/></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="1"/><path d="M16 8V4H4v12h4"/></>,
  minus: <><circle cx="12" cy="12" r="8.5"/><path d="M8.5 12h7"/></>,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></>,
  plus: <><path d="M12 5v14M5 12h14"/></>,
  out: <><path d="M14 4h5v16h-5M4 12h11m0 0-4-4m4 4-4 4"/></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16"/></>,
  side: <><rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M9.5 4.500v15"/></>,
  sliders: <><path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></>,
  sort: <><path d="m8 10 4-4 4 4M8 14l4 4 4-4"/></>,
  up: <><path d="m6 15 6-6 6 6"/></>,
  role: <><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.6-3.8 3.3-6 7-6s6.4 2.2 7 6"/></>,
};
export type IconName = keyof typeof PATHS;

export default function Icon({ name }: { name: IconName }) {
  return <svg className="i" viewBox="0 0 24 24" aria-hidden="true">{PATHS[name]}</svg>;
}
