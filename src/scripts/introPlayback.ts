// Pause playback offscreen or in a hidden tab, without undoing a user's pause.
export function manageIntroPlayback(video: HTMLVideoElement, button: HTMLButtonElement) {
	const motion = matchMedia('(prefers-reduced-motion: reduce)');
	const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection;
	const root = document.documentElement;
	let manual: boolean | undefined;
	let visible = !('IntersectionObserver' in window);
	const sync = () => {
		const permitted = manual ?? (!motion.matches && !connection?.saveData);
		if (!permitted || document.hidden || !visible || root.classList.contains('entry-open')) {
			video.pause();
			return;
		}
		if (video.paused) void video.play().catch(() => {});
	};
	button.addEventListener('click', () => {
		manual = video.paused;
		sync();
	});
	video.addEventListener('playing', () => { button.textContent = 'Pause video'; });
	video.addEventListener('pause', () => { button.textContent = 'Play video'; });
	document.addEventListener('visibilitychange', sync);
	new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
	motion.addEventListener('change', sync);
	connection?.addEventListener('change', sync);
	if ('IntersectionObserver' in window) {
		new IntersectionObserver(entries => {
			visible = entries.some(entry => entry.isIntersecting);
			sync();
		}).observe(video);
	}
	sync();
}
