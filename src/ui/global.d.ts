import type { MeerkatApi } from '../shared/types';

declare global {
  interface Window {
    // Missing when the page is opened in an ordinary browser.
    meerkat?: MeerkatApi;
  }
}
