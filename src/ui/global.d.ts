import type { MeerkatApi } from '../shared/types';

declare global {
	interface Window {
		meerkat?: MeerkatApi;
	}
}
