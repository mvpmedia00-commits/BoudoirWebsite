// Editable image sections. Pages read the matching lists in src/content/images.json.

export type ImageKind = 'image' | 'video';

export type ImageItem = {
	src: string;
	alt?: string;
	id?: string;
	kind?: ImageKind;
	poster?: string;
	mature?: boolean;
	width?: number;
	height?: number;
};

export type ImageSectionKind = 'list' | 'single' | 'slots' | 'strip';

export type ImageSectionSpec = {
	id: string;
	group: string;
	title: string;
	page: string;
	description: string;
	kind: ImageSectionKind;
	/** Alt text is stored on the image and printed on the page. */
	editableAlt?: boolean;
	slots?: readonly { id: string; label: string }[];
};

export const IMAGE_SECTIONS = [
	{
		id: 'site-photos',
		group: 'Across the site',
		title: 'Shared stills',
		page: 'Films, landing pages, link previews',
		description:
			'Named photos used on the Films page, as stand-ins on landing pages without their own gallery, and as the default image when a page is shared.',
		kind: 'slots',
		slots: [
			{ id: 'one', label: 'Films — Boudoir' },
			{ id: 'two', label: 'Films — Artistic Motion' },
			{ id: 'three', label: 'Films — Body Paint' },
			{ id: 'four', label: 'Landing-page stand-in 4' },
			{ id: 'five', label: 'Landing-page stand-in 5' },
			{ id: 'about', label: 'Films — Editorial, and the social image' }
		]
	},
	{
		id: 'every-frame',
		group: 'Home',
		title: 'Every frame, considered',
		page: 'Home and About',
		description:
			'The portraits in the About page footer, in this order. The homepage Art Direction frame uses the feather and crown stills.',
		kind: 'list',
		editableAlt: true
	},
	{
		id: 'consultation',
		group: 'Home',
		title: 'From consultation to delivery',
		page: 'Home',
		description: 'The still beside the four process steps.',
		kind: 'single',
		editableAlt: true
	},
	{
		id: 'about-portrait',
		group: 'Home',
		title: 'About portrait',
		page: 'About',
		description: 'The photograph beside the About introduction.',
		kind: 'single',
		editableAlt: true
	},
	{
		id: 'safe-standins',
		group: 'Home',
		title: 'PG-13 stand-ins',
		page: 'Home and landing pages',
		description:
			'Photos used when Explicit mode is off. The boudoir card and the cinematic still are on the homepage. The process still is kept so the current photo is not lost.',
		kind: 'slots',
		slots: [
			{ id: 'boudoirCover', label: 'Boudoir card (PG-13)' },
			{ id: 'cinematic', label: 'Cinematic finish (PG-13)' },
			{ id: 'process', label: 'Process stand-in' }
		]
	},
	{
		id: 'safe-hero',
		group: 'Home',
		title: 'PG-13 hero stills',
		page: 'Home',
		description:
			'The still photos in the homepage hero while Explicit mode is off. Each slot is a fixed place in the scrolling columns. The video clips in those columns are unchanged.',
		kind: 'slots',
		slots: [
			{ id: 'c1a', label: 'Column 1, second tile' },
			{ id: 'c1b', label: 'Column 1, third tile' },
			{ id: 'c2a', label: 'Column 2, second tile' },
			{ id: 'c2b', label: 'Column 2, third tile' },
			{ id: 'c3a', label: 'Column 3, second tile' },
			{ id: 'c3b', label: 'Column 3, third tile' },
			{ id: 'c4a', label: 'Column 4, first tile' },
			{ id: 'c4b', label: 'Column 4, second tile' },
			{ id: 'c4c', label: 'Column 4, third tile' }
		]
	},
	{
		id: 'gallery-boudoir-explicit',
		group: 'Gallery',
		title: 'Boudoir (18+)',
		page: 'Gallery and Home',
		description: 'Explicit boudoir gallery, in display order. The homepage boudoir card uses the first photo.',
		kind: 'list'
	},
	{
		id: 'gallery-boudoir-safe',
		group: 'Gallery',
		title: 'Boudoir (PG-13)',
		page: 'Gallery',
		description: 'Boudoir gallery shown with Explicit mode off. The gallery overview uses the first photo.',
		kind: 'list'
	},
	{
		id: 'gallery-artistic-nude-explicit',
		group: 'Gallery',
		title: 'Artistic Nude (18+)',
		page: 'Gallery and Home',
		description: 'Artistic nude gallery. The first photo is the cover on the homepage and the gallery overview.',
		kind: 'list'
	},
	{
		id: 'gallery-artistic-nude-safe',
		group: 'Gallery',
		title: 'Artistic Nude (PG-13)',
		page: 'Gallery',
		description: 'Covered artistic portraits shown with Explicit mode off.',
		kind: 'list'
	},
	{
		id: 'gallery-body-paint-explicit',
		group: 'Gallery',
		title: 'Body Paint (18+)',
		page: 'Gallery and Home',
		description: 'Body paint gallery. The homepage card uses the first photo. Wide files (the name contains “-wide”) span two columns.',
		kind: 'list'
	},
	{
		id: 'gallery-body-paint-safe',
		group: 'Gallery',
		title: 'Body Paint (PG-13)',
		page: 'Gallery',
		description: 'Covered body-art portraits shown with Explicit mode off.',
		kind: 'list'
	},
	{
		id: 'gallery-editorial-safe',
		group: 'Gallery',
		title: 'Editorial Portrait (PG-13)',
		page: 'Gallery and Home',
		description:
			'Editorial portraits with no nudity. The homepage card and the gallery overview use the second photo when there is more than one.',
		kind: 'list'
	},
	{
		id: 'gallery-editorial-explicit',
		group: 'Gallery',
		title: 'Editorial Portrait (18+)',
		page: 'Gallery',
		description: 'Editorial gallery in Explicit mode. It starts as the PG-13 set plus the additional frames.',
		kind: 'list'
	},
	{
		id: 'boudoir-film-strip',
		group: 'Films',
		title: 'Boudoir film strip',
		page: 'Films',
		description: 'Photos and clips under Boudoir Films. Clips need a poster. Items marked 18+ show only in Explicit mode.',
		kind: 'strip'
	},
	{
		id: 'artistic-film-strip',
		group: 'Films',
		title: 'Artistic film strip',
		page: 'Films',
		description:
			'The strip under Artistic Motion Studies: seven motion clips, in display order. Clips need a poster. These frames are 18+ and show only in Explicit mode.',
		kind: 'strip'
	},
	{
		id: 'featured-strip',
		group: 'Films',
		title: 'Featured strip',
		page: 'Films and Gallery',
		description:
			'The scrolling strip on Films and the gallery overview. Clips already in the strip can be reordered or removed from the page. New uploads are photos. Removing a clip does not delete it from storage.',
		kind: 'strip'
	}
] as const satisfies readonly ImageSectionSpec[];

export type ImageSectionId = (typeof IMAGE_SECTIONS)[number]['id'];

export const MAX_IMAGES_PER_SECTION = 200;
export const MAX_ALT_LENGTH = 240;
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
