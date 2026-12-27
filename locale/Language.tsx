import { useSyncExternalStore } from 'react';

type Locale = 'en' | 'es';
const base = import.meta.env.BASE_URL;
const key = 'site.language';
function current(): Locale {
  return location.pathname === base + 'es/' ? 'es' : 'en';
}

function syncHead() {
  const lang = current();
  document.documentElement.lang = lang;
  for (const element of document.head.querySelectorAll<HTMLElement>('[data-en][data-es]')) {
    const value = element.dataset[lang]!;
    if (element instanceof HTMLTitleElement) element.text = value;
    else element.setAttribute(element instanceof HTMLLinkElement ? 'href' : 'content', value);
  }
}

function subscribe(listener: () => void) {
  window.addEventListener('popstate', listener);
  return () => window.removeEventListener('popstate', listener);
}
if(typeof window!=='undefined') window.addEventListener('popstate', syncHead);
if (typeof document!=='undefined' && document.documentElement.lang !== current()) syncHead();

const english = (en: string, _es: string) => en;
const spanish = (_en: string, es: string) => es;

export function useText() {
  return useSyncExternalStore(subscribe, current) === 'es' ? spanish : english;
}

function remember(lang: Locale) {
  try {
    localStorage.setItem(key, lang);
  } catch {
    /* Storage may be disabled. */
  }
}
function address(){
 return location.search+location.hash;
}
function subscribeToAddress(listener:()=>void){
 window.addEventListener('hashchange',listener);
 const off=subscribe(listener)
 return ()=>{window.removeEventListener('hashchange',listener);off()}
}
export function Language() {
 const suffix=useSyncExternalStore(subscribeToAddress,address);
  const t = useText();
  return (
    <nav className="site-language" aria-label={t('Language', 'Idioma')}>
      {(['en', 'es'] as const).map((lang) => (
        <a
          key={lang}
          lang={lang}
          hrefLang={lang}
          href={base + (lang === 'es' ? 'es/' : '') + suffix}
          aria-label={lang === 'es' ? 'Español' : 'English'}
          aria-current={lang === current() ? 'page' : undefined}
          onClick={(event) => {
            if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
            event.preventDefault();
            remember(lang);
            if (lang !== current()) {
              history.pushState(history.state, '', base+(lang==='es'?'es/':'')+address());
              window.dispatchEvent(new PopStateEvent('popstate'));
            }
          }}
        >
          {lang.toUpperCase()}
        </a>
      ))}
    </nav>
  );
}
