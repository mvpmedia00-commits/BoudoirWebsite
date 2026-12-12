// Decode a small preview from the existing member-only video URL.
function captureFrame(canvas: HTMLCanvasElement, source: string) {
	return new Promise<void>((resolve) => {
		const video = document.createElement('video');
		video.preload = 'metadata';
		video.muted = true;
		video.playsInline = true;

		const finish = (draw: boolean) => {
			window.clearTimeout(timeout);
			if (draw && video.readyState >= 2 && video.videoWidth && video.videoHeight) {
				const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
				canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
				canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
				const context = canvas.getContext('2d');
				if (context) {
					try {
						context.drawImage(video, 0, 0, canvas.width, canvas.height);
						canvas.hidden = false;
					} catch {
						// Keep the play button usable if the browser cannot decode a preview.
					}
				}
			}
			video.removeEventListener('loadedmetadata', seek);
			video.removeEventListener('seeked', capture);
			video.removeEventListener('error', fail);
			video.removeAttribute('src');
			video.load();
			resolve();
		};
		const capture = () => finish(true);
		const fail = () => finish(false);
		const seek = () => {
			try {
				video.currentTime = Math.min(0.5, (video.duration || 1) * 0.15);
			} catch {
				finish(true);
			}
		};
		const timeout = window.setTimeout(capture, 12000);
		video.addEventListener('loadedmetadata', seek, { once: true });
		video.addEventListener('seeked', capture, { once: true });
		video.addEventListener('error', fail, { once: true });
		video.src = source;
	});
}

export function watchAiFilmThumbnails() {
	const inView = new Set<HTMLAnchorElement>();
	let active = 0;
	const loadVisible = () => {
		for (const card of inView) {
			if (active >= 2) break;
			inView.delete(card);
			observer.unobserve(card);
			const canvas = card.querySelector('canvas');
			const source = card.dataset.full;
			if (!canvas || !source) continue;
			active++;
			void captureFrame(canvas, source).finally(() => {
				active--;
				loadVisible();
			});
		}
	};
	const observer = new IntersectionObserver((entries) => {
		for (const entry of entries) {
			const card = entry.target as HTMLAnchorElement;
			if (entry.isIntersecting) inView.add(card);
			else inView.delete(card);
		}
		loadVisible();
	}, { rootMargin: '100px 0px' });
	return (card: HTMLAnchorElement) => observer.observe(card);
}
