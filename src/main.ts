import { start } from './app';
import { sitePattern } from './site/hosts';
import { installComfort } from './site/comfort';

if (window.top === window && sitePattern.test(location.href)) {
  installComfort();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}
