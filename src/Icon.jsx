import React from 'react';

const paths={
 'calendar-check':<><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 15l2 2 4-4"/></>,
 'calendar-days':<><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/></>,
 calendar:<><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></>,
 chart:<><path d="M3 3v18h18"/><path d="M8 16v-3M13 16V8M18 16V5"/></>,
 'list-checks':<><path d="m3 6 2 2 4-4M3 12l2 2 4-4M3 18l2 2 4-4M11 6h10M11 12h10M11 18h10"/></>,
 timer:<><path d="M10 2h4M12 14l3-3"/><circle cx="12" cy="14" r="8"/><path d="M19 7l1.5-1.5"/></>,
 check:<path d="m5 12 4 4L19 6"/>,
 plus:<path d="M12 5v14M5 12h14"/>,
 moon:<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>,
 sun:<><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></>,
 'chevron-down':<path d="m6 9 6 6 6-6"/>,
 'chevron-up':<path d="m18 15-6-6-6 6"/>,
 'chevron-left':<path d="m15 18-6-6 6-6"/>,
 'chevron-right':<path d="m9 18 6-6-6-6"/>,
 'user-round':<><circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/></>,
 circle:<circle cx="12" cy="12" r="8"/>,
};

export function Icon({name,size=20,className,...props}){
 return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>{paths[name]}</svg>;
}
