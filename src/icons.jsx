const line = { stroke: 'currentColor', strokeLinecap: 'round' };

export const Sliders = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none"><path d="M2 4.5h7M12.5 4.5H14M2 11.5h1.5M7 11.5h7" {...line} strokeWidth="1.3" /><circle cx="10.75" cy="4.5" r="1.75" stroke="currentColor" strokeWidth="1.3" /><circle cx="5.25" cy="11.5" r="1.75" stroke="currentColor" strokeWidth="1.3" /></svg>
);
export const Plus = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1.5v11M1.5 7h11" {...line} strokeWidth="1.4" /></svg>
);
export const Sidebar = () => (
  <svg width="16" height="14" viewBox="0 0 16 14" fill="none"><rect x="0.75" y="0.75" width="14.5" height="12.5" rx="2.5" stroke="currentColor" strokeWidth="1.3" /><path d="M5.5 1v12" stroke="currentColor" strokeWidth="1.3" /></svg>
);
export const Close = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9" {...line} strokeWidth="1.3" /></svg>
);
export const Link = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none"><path d="M6.8 9.2a3 3 0 0 0 4.2 0l2.3-2.3a3 3 0 0 0-4.2-4.2l-.9.9M9.2 6.8a3 3 0 0 0-4.2 0L2.7 9.1a3 3 0 0 0 4.2 4.2l.9-.9" {...line} strokeWidth="1.3" /></svg>
);
export const Code = () => (
  <svg width="16" height="12" viewBox="0 0 16 12" fill="none"><path d="M5 2L1.5 6 5 10M11 2l3.5 4L11 10" {...line} strokeWidth="1.4" strokeLinejoin="round" /></svg>
);
export const Bullets = () => (
  <svg width="16" height="12" viewBox="0 0 16 12" fill="none"><circle cx="2" cy="2" r="1.2" fill="currentColor" /><circle cx="2" cy="6" r="1.2" fill="currentColor" /><circle cx="2" cy="10" r="1.2" fill="currentColor" /><path d="M6 2h9M6 6h9M6 10h9" {...line} strokeWidth="1.3" /></svg>
);
export const Numbers = () => (
  <svg width="16" height="13" viewBox="0 0 16 13" fill="none"><path d="M1.5 1.5h1v3M1 9h2l-2 2.5h2" {...line} strokeWidth="1.1" strokeLinejoin="round" /><path d="M6 3h9M6 10h9" {...line} strokeWidth="1.3" /></svg>
);
export const Checklist = () => (
  <svg width="16" height="13" viewBox="0 0 16 13" fill="none"><circle cx="2.8" cy="3" r="2" stroke="currentColor" strokeWidth="1.1" /><circle cx="2.8" cy="10" r="2" fill="currentColor" /><path d="M7 3h8M7 10h8" {...line} strokeWidth="1.3" /></svg>
);
export const Calendar = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none"><rect x="1.65" y="2.65" width="12.7" height="11.7" rx="2.2" stroke="currentColor" strokeWidth="1.3" /><path d="M1.8 6.2h12.4M5 1.2v2.6M11 1.2v2.6" {...line} strokeWidth="1.3" /><circle cx="8" cy="10" r="1.2" fill="currentColor" /></svg>
);
export const Wide = () => (
  <svg width="16" height="14" viewBox="0 0 16 14" fill="none"><path d="M1 1.5v11M15 1.5v11M4.5 7h7M6.5 5L4.5 7l2 2M9.5 5l2 2-2 2" {...line} strokeWidth="1.3" strokeLinejoin="round" /></svg>
);
export const More = () => (
  <svg width="15" height="4" viewBox="0 0 15 4" fill="none"><circle cx="2" cy="2" r="1.4" fill="currentColor" /><circle cx="7.5" cy="2" r="1.4" fill="currentColor" /><circle cx="13" cy="2" r="1.4" fill="currentColor" /></svg>
);
export const Pin = () => (
  <svg width="10" height="12" viewBox="0 0 10 12" fill="none"><path d="M2.5 1h5M3.2 1v3.6L1.2 7h7.6L6.8 4.6V1M5 7v4.4" {...line} strokeWidth="1.2" strokeLinejoin="round" /></svg>
);
export const Image = () => (
  <svg width="14" height="12" viewBox="0 0 14 12" fill="none"><rect x="0.65" y="0.65" width="12.7" height="10.7" rx="2" stroke="currentColor" strokeWidth="1.3" /><path d="M1 9l3.5-3.5L8 9l2-2 3 3" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /></svg>
);
export const Search = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="5.2" stroke="currentColor" strokeWidth="1.4" /><path d="M11 11l3.5 3.5" {...line} strokeWidth="1.4" /></svg>
);
export const Sound = () => (
  <svg width="14" height="12" viewBox="0 0 14 12" fill="none"><path d="M1 6h1.2M3.8 3.5v5M6.4 1v10M9 3v6M11.6 4.5v3" {...line} strokeWidth="1.3" /></svg>
);
export const Handle = () => (
  <svg width="8" height="14" viewBox="0 0 8 14" fill="currentColor"><circle cx="2" cy="2" r="1.3" /><circle cx="6" cy="2" r="1.3" /><circle cx="2" cy="7" r="1.3" /><circle cx="6" cy="7" r="1.3" /><circle cx="2" cy="12" r="1.3" /><circle cx="6" cy="12" r="1.3" /></svg>
);

// The icons of the Sync section, drawn on a 24 grid.
const g24 = (size, width, d) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block', flex: 'none' }}>{d}</svg>
);
export const Key = ({ size = 16, width = 1.9 }) => g24(size, width, <><circle cx="8" cy="15.5" r="4.3" /><path d="M11.2 12.3L19.5 4M16 7.5l3 3M13.5 10l2.2 2.2" /></>);
export const Check = ({ size = 23, width = 2.2 }) => g24(size, width, <path d="M5 12.5l4.5 4.5L19 7" />);
export const Clock = () => g24(23, 2.2, <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
export const NoWifi = () => g24(23, 2.2, <><path d="M4 9.5a12 12 0 0 1 5-2.7M20 9.5a12 12 0 0 0-7.5-3.3M7.5 13.2a7 7 0 0 1 3-1.6M16.5 13.2a7 7 0 0 0-1.8-1.2M4 4l16 16" /><circle cx="12" cy="17.5" r="1.1" fill="currentColor" /></>);
export const Alert = () => g24(23, 2.2, <><path d="M12 6v7.5" /><circle cx="12" cy="17.5" r="1.1" fill="currentColor" /></>);
export const Pencil = () => g24(18, 1.9, <path d="M4 20l1-4L16.5 4.5l3 3L8 19z" />);
export const Eye = ({ off }) => g24(17, 1.8, <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="3" />{off && <path d="M4 4l16 16" />}</>);
