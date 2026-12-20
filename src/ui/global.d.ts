import type { RadarApi } from '../shared/types';

declare global {
  interface Window {
    // Missing when the page is opened in an ordinary browser.
    radar?: RadarApi;
  }
}
