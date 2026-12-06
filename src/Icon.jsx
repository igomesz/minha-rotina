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
 users:<><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
 copy:<><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></>,
 'bell':<><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></>,
 'bell-off':<><path d="M10 21h4M18 8a6 6 0 0 0-9.5-4.8M6 8c0 3.2-.6 5-1.6 6.2M3 3l18 18"/><path d="M7 17h14c0-2-3-2-3-9"/></>,
 'grid-2x2':<><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/></>,
 dumbbell:<><path d="M6 5v14M18 5v14M3 9v6M21 9v6M6 12h12"/></>,
 'boxing-glove':<><path d="M8 11V8a3 3 0 0 1 6 0v2a3 3 0 0 1 6 2v3a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-2a3 3 0 0 1 4-2Z"/><path d="M8 11h5M9 20v2h7v-2"/></>,
 languages:<><path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1m14 19-5-9-5 9m2-4h6"/></>,
 'book-open':<><path d="M12 7v14M3 18V5a1 1 0 0 1 1-1h4a4 4 0 0 1 4 4 4 4 0 0 1 4-4h4a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-4a4 4 0 0 0-4 2 4 4 0 0 0-4-2H4a1 1 0 0 1-1-1Z"/></>,
 'book-open-check':<><path d="M12 7v14M3 18V5a1 1 0 0 1 1-1h4a4 4 0 0 1 4 4 4 4 0 0 1 4-4h4a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-4a4 4 0 0 0-4 2 4 4 0 0 0-4-2H4a1 1 0 0 1-1-1Z"/><path d="m15 12 1.5 1.5L19 11"/></>,
 'code-2':<><path d="m8 17-5-5 5-5M16 7l5 5-5 5M14 4l-4 16"/></>,
 droplet:<><path d="M12 22a8 8 0 0 0 8-8c0-4-8-12-8-12S4 10 4 14a8 8 0 0 0 8 8Z"/><path d="M8 15a4 4 0 0 0 4 4"/></>,
 'hands-praying':<><path d="m12 3-3 3v5l-2 2-1 4 3 4h6l3-4-1-4-2-2V6l-3-3Z"/><path d="M12 3v17M9 6 6 5 4 8l2 6m9-8 3-1 2 3-2 6M8 12h8M10 21v-4h4v4"/></>,
 'person-running':<><circle cx="14" cy="4" r="2"/><path d="m7 21 3-6 4 2 2 4M19 11l-5 1-4-3-3 4H4m6-4 3-3 4 1 2 3"/></>,
 flame:<path d="M8.5 14.5A3.5 3.5 0 0 0 12 18a3.5 3.5 0 0 0 3.5-3.5c0-1.6-.9-2.7-2.5-4.5-.2 1.4-1 2.1-1 2.1S11.7 8.5 9 6c.4 3-2.5 4.5-2.5 8.5a5.5 5.5 0 0 0 11 0c0-2-1-3.5-2-4.5"/>,
 circle:<circle cx="12" cy="12" r="8"/>,
};

export function Icon({name,size=20,className,...props}){
 return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>{paths[name]}</svg>;
}
