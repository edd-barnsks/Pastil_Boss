import React from 'react';
export const placeholder = '/images/products/placeholder.svg';
export const defaultLogo = '/images/branding/logo.png';
export function imageSource(src) {
    if (!src) return placeholder;
    const base = import.meta.env.PROD ? '/api' : (import.meta.env.VITE_API_BASE_URL || '/api');
    if (src.startsWith('/storage/') && /^https?:\/\//i.test(base)) return new URL(src, base).href;
    return src;
}
export default function SafeImage({src, fallback = placeholder, ...props}) {
    return <img {...props} src={src ? imageSource(src) : fallback} onError={e => { if (e.currentTarget.getAttribute('src') !== fallback) e.currentTarget.src = fallback; }} />;
}
