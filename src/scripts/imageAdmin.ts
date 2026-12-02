type Kind = 'list' | 'single' | 'slots' | 'strip';
type Slot = { id: string; label: string };
type Spec = {
	id: string;
	group: string;
	title: string;
	page: string;
	description: string;
	kind: Kind;
	editableAlt?: boolean;
	slots?: Slot[];
};
type Item = {
	src: string;
	alt?: string;
	id?: string;
	kind?: 'image' | 'video';
	poster?: string;
	mature?: boolean;
	width?: number;
	height?: number;
};
type Doc = { version: 1; sections: Record<string, { images: Item[] }> };
type Payload = { sections: Spec[]; document: Doc; note: string; maxUploadBytes: number; revision: string | null };

const ACCEPT = '.jpg,.jpeg,.png,.webp,.avif,image/jpeg,image/png,image/webp,image/avif';
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
// Vercel rejects a function request over about 4.5 MB before this app runs. Stay under that, including the multipart wrapper.
const REQUEST_LIMIT = 3.6 * 1024 * 1024;

export function startImageAdmin(root: HTMLElement) {
	const dataEl = root.querySelector<HTMLScriptElement>('#image-admin-data');
	const payload = JSON.parse(dataEl?.textContent || '{}') as Payload;
	const sections = payload.sections;
	let doc = structuredClone(payload.document) as Doc;
	let baseline = structuredClone(doc) as Doc;
	let active = sections[0]?.id ?? '';
	let revision = payload.revision;
	let dirty = false;
	let busy = false;
	let replaceAt = 0;
	let slotPick = 0;

	const required = <T extends Element>(element: T | null) => {
		if (!element) throw new Error('Image admin is missing part of the page.');
		return element;
	};
	const nav = required(root.querySelector<HTMLElement>('#section-nav'));
	const title = required(root.querySelector<HTMLElement>('#section-title'));
	const description = required(root.querySelector<HTMLElement>('#section-description'));
	const page = required(root.querySelector<HTMLElement>('#section-page'));
	const dropLabel = required(root.querySelector<HTMLElement>('#drop-label'));
	const pick = required(root.querySelector<HTMLButtonElement>('#pick-files'));
	const urlForm = required(root.querySelector<HTMLFormElement>('#url-form'));
	const urlInput = required(root.querySelector<HTMLInputElement>('#url-input'));
	const urlButton = required(root.querySelector<HTMLButtonElement>('#url-button'));
	const slotLabel = required(root.querySelector<HTMLElement>('#slot-picker'));
	const slotSelect = required(root.querySelector<HTMLSelectElement>('#slot-select'));
	const status = required(root.querySelector<HTMLElement>('#status'));
	const list = required(root.querySelector<HTMLElement>('#image-list'));
	const save = required(root.querySelector<HTMLButtonElement>('#save'));
	const reset = required(root.querySelector<HTMLButtonElement>('#reset'));
	const zone = required(root.querySelector<HTMLElement>('#drop-zone'));
	const addInput = required(root.querySelector<HTMLInputElement>('#add-files'));
	const replaceInput = required(root.querySelector<HTMLInputElement>('#replace-file'));
	const editorControls = required(root.querySelector<HTMLFieldSetElement>('#editor-controls'));
	const note = required(root.querySelector<HTMLElement>('#source-note'));

	note.textContent = payload.note;
	addInput.accept = ACCEPT;
	replaceInput.accept = ACCEPT;

	const spec = () => sections.find((section) => section.id === active) ?? sections[0];
	const images = () => doc.sections[active]?.images ?? [];
	const canAdd = () => spec().kind === 'list' || spec().kind === 'strip';

	const setStatus = (message: string) => {
		status.textContent = message;
	};

	const syncActions = () => {
		editorControls.disabled = busy;
		save.disabled = busy || !dirty || revision === null;
		reset.disabled = busy;
		pick.disabled = busy;
		urlButton.disabled = busy;
		const count = nav.querySelector(`[data-count="${CSS.escape(active)}"]`);
		if (count) count.textContent = String(images().length);
	};

	const markDirty = () => {
		dirty = true;
		syncActions();
	};

	function fileProblem(file: File) {
		if (file.size > 40 * 1024 * 1024) return `${file.name} is larger than 40 MB.`;
		const extOk = /\.(jpe?g|png|webp|avif)$/i.test(file.name);
		const named = /\.[a-z0-9]+$/i.test(file.name);
		if (named && !extOk) return `${file.name} must be a JPEG, PNG, WebP, or AVIF image.`;
		if (file.type && file.type !== 'image/jpg' && !TYPES.has(file.type)) {
			return `${file.name} must be a JPEG, PNG, WebP, or AVIF image.`;
		}
		return '';
	}

	function failureText(value: string) {
		return value
			.replace(/<[^>]*>/g, ' ')
			.replace(/accesskey\s*[:=]\s*\S+/gi, 'accesskey=[hidden]')
			.replace(/\b(?:ghp_|github_pat_|Bearer\s+)[A-Za-z0-9._-]{8,}/gi, '[hidden]')
			.replace(/\s+/g, ' ')
			.trim()
			.slice(0, 280);
	}

	async function failureMessage(response: Response) {
		const text = await response.text().catch(() => '');
		let detail = '';
		try {
			const parsed = JSON.parse(text) as { error?: unknown };
			if (typeof parsed.error === 'string') detail = failureText(parsed.error);
		} catch {
			detail = failureText(text);
		}
		if (response.status === 413 && !detail) {
			detail = 'The photo is larger than the server can accept.';
		}
		return `Upload failed (${response.status})${detail ? `: ${detail}` : ''}`;
	}

	function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
		return new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality));
	}

	async function compressForUpload(file: File) {
		let bitmap: ImageBitmap;
		try {
			bitmap = await createImageBitmap(file);
		} catch {
			throw new Error(`${file.name} could not be reduced in the browser. Export it as a JPEG under 4 MB and try again.`);
		}
		const keepAlpha = file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/avif' || /\.(png|webp|avif)$/i.test(file.name);
		const type = keepAlpha ? 'image/webp' : 'image/jpeg';
		let edge = 2560;
		let quality = 0.85;
		let blob: Blob | null = null;
		try {
			for (let attempt = 0; attempt < 8; attempt++) {
				const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
				const width = Math.max(1, Math.round(bitmap.width * scale));
				const height = Math.max(1, Math.round(bitmap.height * scale));
				const canvas = document.createElement('canvas');
				canvas.width = width;
				canvas.height = height;
				const context = canvas.getContext('2d');
				if (!context) throw new Error('Could not prepare that image.');
				context.drawImage(bitmap, 0, 0, width, height);
				blob = await canvasBlob(canvas, type, quality);
				if (keepAlpha && blob?.type !== 'image/webp') throw new Error('This browser cannot preserve transparency while reducing this file. Upload a PNG or WebP under 3.6 MB.');
				if (blob && blob.size <= REQUEST_LIMIT) break;
				if (quality > 0.5) quality -= 0.12;
				else edge = Math.round(edge * 0.75);
			}
		} finally {
			bitmap.close();
		}
		if (!blob || blob.size > REQUEST_LIMIT) {
			throw new Error(`${file.name} is still over 4 MB after reducing it. Try a smaller photo.`);
		}
		const usedType = blob.type || type;
		const usedExt = usedType === 'image/webp' ? 'webp' : 'jpg';
		const name = file.name.replace(/\.[^.]+$/i, '') || 'image';
		return new File([blob], `${name}.${usedExt}`, { type: usedType });
	}

	async function prepareUpload(file: File) {
		const problem = fileProblem(file);
		if (problem) throw new Error(problem);
		if (file.size <= REQUEST_LIMIT) return file;
		setStatus(`Reducing ${file.name} so it can upload…`);
		return compressForUpload(file);
	}

	function withSrc(item: Item, src: string): Item {
		const next: Item = { ...item, src };
		delete next.width;
		delete next.height;
		return next;
	}

	async function uploadOne(file: File) {
		if (busy) return '';
		busy = true;
		syncActions();
		let prepared: File;
		try {
			prepared = await prepareUpload(file);
		} catch (error) {
			setStatus(error instanceof Error ? error.message : 'Could not prepare that image.');
			busy = false;
			syncActions();
			return '';
		}
		const body = new FormData();
		body.append('file', prepared);
		busy = true;
		syncActions();
		const reduced = prepared.size < file.size ? ` (reduced from ${Math.ceil(file.size / 1024)} KB)` : '';
		setStatus(`Uploading ${prepared.name}${reduced}…`);
		try {
			const response = await fetch('/api/admin/upload', { method: 'POST', body, credentials: 'same-origin' });
			if (response.status === 401) {
				dirty = false;
				location.href = '/admin';
				return '';
			}
			if (!response.ok) {
				setStatus(await failureMessage(response));
				return '';
			}
			const result = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
			if (!result.url) {
				setStatus(result.error ? `Upload failed: ${failureText(result.error)}` : 'Upload failed: the server did not return an image address.');
				return '';
			}
			return result.url;
		} catch (error) {
			const detail = error instanceof Error ? failureText(error.message) : '';
			setStatus(detail ? `Upload failed: ${detail}` : 'Upload failed.');
			return '';
		} finally {
			busy = false;
			syncActions();
		}
	}

	function addImage(src: string) {
		const item: Item = { src };
		if (spec().kind === 'strip') item.kind = 'image';
		images().push(item);
		markDirty();
		renderGrid();
		setStatus('Added. Save to publish it.');
	}

	function replaceImage(index: number, src: string) {
		const current = images()[index];
		if (!current) return;
		images()[index] = withSrc(current, src);
		markDirty();
		renderGrid();
		setStatus('Replaced. Save to publish it. The previous file stays in storage.');
	}

	function renderNav() {
		nav.replaceChildren();
		let group = '';
		for (const section of sections) {
			if (section.group !== group) {
				group = section.group;
				const heading = document.createElement('p');
				heading.className = 'group';
				heading.textContent = group;
				nav.append(heading);
			}
			const button = document.createElement('button');
			button.type = 'button';
			button.className = section.id === active ? 'is-active' : '';
			button.setAttribute('aria-current', section.id === active ? 'true' : 'false');
			const label = document.createElement('span');
			label.textContent = section.title;
			const count = document.createElement('span');
			count.className = 'count';
			count.dataset.count = section.id;
			count.textContent = String(doc.sections[section.id]?.images.length ?? 0);
			button.append(label, count);
			button.addEventListener('click', () => {
				active = section.id;
				slotPick = 0;
				render();
			});
			nav.append(button);
		}
	}

	function renderGrid() {
		const section = spec();
		list.replaceChildren();
		images().forEach((item, index) => {
			const card = document.createElement('li');
			card.className = 'card';
			card.dataset.index = String(index);
			card.draggable = canAdd();

			const frame = document.createElement('div');
			frame.className = 'frame';
			const img = document.createElement('img');
			img.alt = '';
			img.draggable = false;
			img.loading = 'lazy';
			img.src = item.kind === 'video' ? item.poster || '' : item.src;
			frame.append(img);
			if (item.kind === 'video') {
				const badge = document.createElement('span');
				badge.className = 'badge';
				badge.textContent = 'Clip';
				frame.append(badge);
			} else if (item.mature) {
				const badge = document.createElement('span');
				badge.className = 'badge';
				badge.textContent = '18+';
				frame.append(badge);
			}
			card.append(frame);

			if (section.kind === 'slots') {
				const slot = section.slots?.find((entry) => entry.id === item.id);
				const name = document.createElement('p');
				name.className = 'slot-name';
				name.textContent = slot?.label || item.id || '';
				card.append(name);
			}

			const address = document.createElement('p');
			address.className = 'src';
			address.textContent = item.src;
			card.append(address);

			if (section.editableAlt && item.kind !== 'video') {
				const label = document.createElement('label');
				label.textContent = 'Alt text';
				const input = document.createElement('input');
				input.type = 'text';
				input.maxLength = 240;
				input.value = item.alt || '';
				input.addEventListener('input', () => {
					const current = images()[index];
					if (!current) return;
					const alt = input.value.trim();
					if (alt) current.alt = alt;
					else delete current.alt;
					markDirty();
				});
				label.append(input);
				card.append(label);
			}

			const controls = document.createElement('div');
			controls.className = 'controls';
			const button = (text: string, action: string, disabled = false) => {
				const element = document.createElement('button');
				element.type = 'button';
				element.textContent = text;
				element.dataset.action = action;
				element.disabled = disabled || busy;
				return element;
			};
			if (canAdd()) {
				controls.append(button('Up', 'up', index === 0), button('Down', 'down', index === images().length - 1));
			}
			if (item.kind !== 'video') controls.append(button('Replace', 'replace'));
			if (canAdd()) controls.append(button('Remove', 'remove'));
			card.append(controls);

			card.addEventListener('dragstart', (event) => {
				if (busy || !canAdd()) { event.preventDefault(); return; }
				event.dataTransfer?.setData('application/x-admin-image', String(index));
				if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
			});
			card.addEventListener('dragover', (event) => {
				const types = [...(event.dataTransfer?.types ?? [])];
				if (!types.includes('application/x-admin-image') && !types.includes('Files')) return;
				event.preventDefault();
				event.stopPropagation();
			});
			card.addEventListener('drop', (event) => {
				if (busy) { event.preventDefault(); return; }
				const files = event.dataTransfer?.files;
				if (files && files.length > 0) {
					event.preventDefault();
					event.stopPropagation();
					if (item.kind === 'video') {
						setStatus('Clips stay as they are. Remove the clip from the strip, or drop the photo on the panel to add it.');
						return;
					}
					void uploadOne(files[0]).then((url) => {
						if (url) replaceImage(index, url);
					});
					return;
				}
				const marker = event.dataTransfer?.getData('application/x-admin-image');
				if (!marker) return;
				event.preventDefault();
				event.stopPropagation();
				const from = Number(marker);
				if (!Number.isInteger(from) || from === index) return;
				const next = images();
				const [moved] = next.splice(from, 1);
				if (!moved) return;
				next.splice(index, 0, moved);
				markDirty();
				renderGrid();
			});

			list.append(card);
		});
	}

	function render() {
		const section = spec();
		title.textContent = section.title;
		description.textContent = section.description;
		page.textContent = section.page;
		const adding = canAdd();
		dropLabel.textContent = adding
			? 'Drop photos here, or choose files. JPEG, PNG, WebP, or AVIF. Photos over about 4 MB are reduced in the browser before upload.'
			: 'Drop a photo onto a card to replace it. JPEG, PNG, WebP, or AVIF. Photos over about 4 MB are reduced in the browser before upload.';
		pick.hidden = false;
		pick.textContent = adding ? 'Choose images' : 'Choose a replacement';
		addInput.multiple = adding;
		urlButton.textContent = adding ? 'Add address' : 'Replace with address';
		slotLabel.hidden = section.kind !== 'slots';
		if (section.kind === 'slots' && section.slots) {
			slotSelect.replaceChildren();
			section.slots.forEach((slot, index) => {
				const option = document.createElement('option');
				option.value = String(index);
				option.textContent = slot.label;
				option.selected = index === slotPick;
				slotSelect.append(option);
			});
		}
		renderNav();
		renderGrid();
		syncActions();
	}

	list.addEventListener('click', (event) => {
		const target = event.target;
		if (!(target instanceof HTMLElement)) return;
		const control = target.closest<HTMLButtonElement>('button[data-action]');
		if (!control || control.disabled) return;
		const card = control.closest<HTMLElement>('[data-index]');
		const index = Number(card?.dataset.index);
		if (!Number.isInteger(index)) return;
		const action = control.dataset.action;
		const next = images();
		if (action === 'up' || action === 'down') {
			const targetIndex = index + (action === 'up' ? -1 : 1);
			if (targetIndex < 0 || targetIndex >= next.length) return;
			const [item] = next.splice(index, 1);
			if (!item) return;
			next.splice(targetIndex, 0, item);
			markDirty();
			renderGrid();
		} else if (action === 'remove') {
			next.splice(index, 1);
			markDirty();
			renderGrid();
			setStatus('Removed from this section. Save to publish. The file stays in storage.');
		} else if (action === 'replace') {
			replaceAt = index;
			replaceInput.click();
		}
	});

	pick.addEventListener('click', () => {
		if (canAdd()) addInput.click();
		else {
			replaceAt = spec().kind === 'single' ? 0 : slotPick;
			replaceInput.click();
		}
	});

	addInput.addEventListener('change', () => {
		const files = [...(addInput.files ?? [])];
		addInput.value = '';
		void (async () => {
			for (const file of files) {
				const url = await uploadOne(file);
				if (!url) return;
				if (canAdd()) addImage(url);
				else replaceImage(spec().kind === 'single' ? 0 : slotPick, url);
			}
		})();
	});

	replaceInput.addEventListener('change', () => {
		const file = replaceInput.files?.[0];
		replaceInput.value = '';
		if (!file) return;
		void uploadOne(file).then((url) => {
			if (url) replaceImage(replaceAt, url);
		});
	});

	urlForm.addEventListener('submit', (event) => {
		event.preventDefault();
		const src = urlInput.value.trim();
		const path = src.split('?')[0] ?? src;
		if (!/^https:\/\/\S+$/.test(src) && !/^\/(?!\/)\S+$/.test(src)) {
			setStatus('Use an https image address, or a path that starts with /.');
			return;
		}
		if (!/\.(jpe?g|png|webp|avif)$/i.test(path)) {
			setStatus('That address does not end in .jpg, .png, .webp, or .avif.');
			return;
		}
		if (canAdd()) addImage(src);
		else replaceImage(spec().kind === 'single' ? 0 : slotPick, src);
		urlInput.value = '';
	});

	slotSelect.addEventListener('change', () => {
		slotPick = Number(slotSelect.value) || 0;
	});

	zone.addEventListener('dragover', (event) => {
		if (![...(event.dataTransfer?.types ?? [])].includes('Files')) return;
		event.preventDefault();
		zone.classList.add('is-dropping');
	});
	zone.addEventListener('dragleave', () => zone.classList.remove('is-dropping'));
	zone.addEventListener('drop', (event) => {
		if (busy) { event.preventDefault(); return; }
		if (event.target instanceof HTMLElement && event.target.closest('.card')) return;
		const files = event.dataTransfer?.files;
		if (!files || files.length === 0) return;
		event.preventDefault();
		zone.classList.remove('is-dropping');
		const chosen = [...files];
		void (async () => {
			for (const [index, file] of chosen.entries()) {
				const url = await uploadOne(file);
				if (!url) return;
				if (canAdd()) addImage(url);
				else if (index === 0) replaceImage(spec().kind === 'single' ? 0 : slotPick, url);
			}
		})();
	});

	save.addEventListener('click', () => {
		void (async () => {
			busy = true;
			syncActions();
			setStatus('Saving…');
			try {
				const response = await fetch('/api/admin/images', {
					method: 'PUT',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ document: doc, revision })
				});
				const result = (await response.json().catch(() => ({}))) as {
					error?: string;
					unchanged?: boolean;
					document?: Doc;
					revision?: string;
				};
				if (response.status === 401) {
					dirty = false;
					location.href = '/admin';
					return;
				}
				if (!response.ok) {
					setStatus(result.error || 'Save failed.');
					return;
				}
				if (result.revision) revision = result.revision;
				if (result.document) {
					doc = result.document;
					baseline = structuredClone(doc);
				}
				dirty = false;
				busy = false;
				render();
				setStatus(
					result.unchanged
						? 'No changes to save.'
						: 'Saved to the repository. The live site updates when Vercel finishes rebuilding.'
				);
			} catch {
				setStatus('Save failed.');
			} finally {
				busy = false;
				syncActions();
			}
		})();
	});

	reset.addEventListener('click', () => {
		doc.sections[active] = structuredClone(baseline.sections[active]);
		dirty = JSON.stringify(doc) !== JSON.stringify(baseline);
		render();
		setStatus(dirty ? 'Reset this section to the last saved copy.' : 'This section matches the last saved copy.');
	});

	window.addEventListener('beforeunload', (event) => {
		if (!dirty) return;
		event.preventDefault();
	});

	render();
}
