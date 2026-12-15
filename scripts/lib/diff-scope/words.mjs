import { quoteWord } from '../shell-quote.mjs';

export const unique = (items) => [...new Set(items)];
export const quote = (file) => (/^[\w@%+=:,./-]+$/.test(file) ? file : quoteWord(file, false));
export const joined = (files) => files.map(quote).join(' ');
export const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
