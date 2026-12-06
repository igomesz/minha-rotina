import React from 'react';
import {Icon} from './Icon';

export function NotificationBell({enabled,disabled=false,label,title,onClick}){
 return <button type="button" className="quiet notification-toggle" disabled={disabled} aria-pressed={enabled} aria-label={label} title={title} onClick={onClick}><Icon name={enabled?'bell':'bell-off'} size={17}/></button>;
}
