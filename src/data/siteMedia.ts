import { bunnyMedia } from '../lib/bunnyMedia';

const SITE_MEDIA_ORIGIN = {
	one: 'https://res.cloudinary.com/douekbaqn/image/upload/f_auto,q_auto,w_900,c_fill/v1771009257/5B1A0245_yo4xcf.jpg',
	two: 'https://res.cloudinary.com/douekbaqn/image/upload/f_auto,q_auto,w_900,c_fill/v1771009327/84BC53CD-AC43-4BC4-8C9F-1E2C86489101_m2jwtm.jpg',
	// 5B1A2340_hocjor.jpg (dg4xwrzu9) was deleted from Cloudinary, so `three` and `about` use the
	// working douekbaqn photos until it is re-uploaded. To restore it, put back:
	// https://res.cloudinary.com/dg4xwrzu9/image/upload/f_auto,q_auto,w_900,c_fill/v1772942536/5B1A2340_hocjor.jpg
	three: 'https://res.cloudinary.com/douekbaqn/image/upload/f_auto,q_auto,w_900,c_fill/v1771009327/84BC53CD-AC43-4BC4-8C9F-1E2C86489101_m2jwtm.jpg',
	four: 'https://res.cloudinary.com/douekbaqn/image/upload/f_auto,q_auto,w_1200,c_fill/v1771009257/5B1A0245_yo4xcf.jpg',
	five: 'https://res.cloudinary.com/douekbaqn/image/upload/f_auto,q_auto,w_1200,c_fill/v1771009327/84BC53CD-AC43-4BC4-8C9F-1E2C86489101_m2jwtm.jpg',
	about: 'https://res.cloudinary.com/douekbaqn/image/upload/f_auto,q_auto,w_1200,c_fill/v1771009257/5B1A0245_yo4xcf.jpg'
} as const;

export const SITE_MEDIA = Object.fromEntries(
	Object.entries(SITE_MEDIA_ORIGIN).map(([key, url]) => [key, bunnyMedia(url)])
) as { [Key in keyof typeof SITE_MEDIA_ORIGIN]: string };

/**
 * Portfolio photos uploaded to bunny.net storage. Camera JPGs are large, so each link asks for a
 * resized copy with ?width=; that takes effect once Bunny Optimizer is enabled on the pull zone
 * (otherwise Bunny ignores it and sends the original).
 */
const BUNNY_PHOTOS = 'https://boudoir123mvp.b-cdn.net';
/** Bunny storage pull zone that holds uploaded photos and homepage videos. */
export const BUNNY_STORAGE_ORIGIN = BUNNY_PHOTOS;
const photo = (file: string, width = 1200) => `${BUNNY_PHOTOS}/${file}?width=${width}`;

/**
 * Homepage videos on Bunny storage: short muted loops made from the original clips (480px wide for
 * the hero wall, 720px for the larger section videos), each with a first-frame poster. Upload
 * hero-<code>.mp4 and hero-<code>.jpg to the root of the storage zone.
 */
type Clip = { src: string; poster: string };
const clip = (code: string): Clip =>
	code === 'nejhyj'
		? {
				src: 'https://boudoir123mvp.b-cdn.net/hero-nejhyj.MP4',
				poster: 'https://boudoir123mvp.b-cdn.net/hero-nejhyj.JPEG'
			}
		: {
				src: `${BUNNY_PHOTOS}/hero-${code}.mp4`,
				poster: `${BUNNY_PHOTOS}/hero-${code}.jpg`
			};

/** Hero wall: four scrolling columns; reverse columns scroll upward. All clips are 18+. */
export const HERO_COLUMNS: { reverse?: boolean; clips: Clip[] }[] = [
	{ clips: ['lj5m91', 'b0ucez', 'ja5w2s', 'nheho7'].map(clip) },
	{ reverse: true, clips: ['xclx4p', 'fjp7bx', 'mlpgmf', 'mgwdsn'].map(clip) },
	{ clips: ['piongb', 'b29nwo', 'rilxzp', 'enob5b'].map(clip) },
	{ reverse: true, clips: ['nqtvab', 'nejhyj', 'ufc7db', 'wac5uk'].map(clip) }
];

/** One image or short muted video in the scrolling strips on the Films and Portfolio pages. */
/** mature: shown only in Explicit mode. */
export type StripItem = { kind: 'image' | 'video'; src: string; poster?: string; mature?: boolean };

/** Scrolling strips (Films and Portfolio pages). Small files sized for the strip tiles. */
export const STRIP_MEDIA: StripItem[] = [
	{ kind: 'image', src: `${BUNNY_PHOTOS}/strip-01.jpg`, mature: true },
	{ kind: 'video', src: `${BUNNY_PHOTOS}/strip-bts.mp4`, poster: `${BUNNY_PHOTOS}/strip-bts.jpg`, mature: true },
	{ kind: 'image', src: `${BUNNY_PHOTOS}/strip-02.jpg`, mature: true },
	{ kind: 'video', src: `${BUNNY_PHOTOS}/strip-photographer.mp4`, poster: `${BUNNY_PHOTOS}/strip-photographer.jpg` },
	{ kind: 'image', src: `${BUNNY_PHOTOS}/strip-03.jpg` },
	{ kind: 'video', src: `${BUNNY_PHOTOS}/strip-blacklight.mp4`, poster: `${BUNNY_PHOTOS}/strip-blacklight.jpg`, mature: true }
];

/** Homepage "Art Direction" moodboard: three different sets. The blacklight one has nudity. */
export const ART_DIRECTION = {
	feathers: photo('editorial-07-wide.jpg'),
	blacklight: photo('bodypaint-03.jpg'),
	crown: photo('editorial-06.jpg')
};

/** Strip under the Boudoir Films section on /films. Same three frames as before the November set. */
export const BOUDOIR_FILM_STRIP: StripItem[] = ['strip-boudoir-01.jpg', 'strip-boudoir-02.jpg', 'strip-boudoir-03.jpg'].map(
	(file) => ({ kind: 'image', src: `${BUNNY_PHOTOS}/${file}` })
);

/**
 * PG-13 versions (Explicit switch off). Only photos and clips checked to contain no nudity belong here.
 * 18+ media without a stand-in shows an ExplicitLock card instead.
 */
const bunny = (file: string) => `${BUNNY_PHOTOS}/${file}`;
export const SAFE_MEDIA = {
	boudoirCover: bunny('strip-boudoir-01.jpg'),
	cinematic: photo('editorial-04-wide.jpg'),
	process: bunny('strip-boudoir-02.jpg')
};

export type HeroTile = { kind: 'video' | 'image'; src: string; poster?: string };
const heroVideo = (file: string, poster: string): HeroTile => ({ kind: 'video', src: bunny(file), poster: bunny(poster) });
const heroImage = (url: string): HeroTile => ({ kind: 'image', src: url });

/** Rolling hero in PG-13 mode: the non-nude clips plus non-nude photos. Each column starts with a clip where possible. */
export const SAFE_HERO_COLUMNS: { reverse?: boolean; tiles: HeroTile[] }[] = [
	{ tiles: [heroVideo('reel-luxury.mp4', 'reel-luxury.jpg'), heroImage(bunny('strip-boudoir-01.jpg')), heroImage(photo('editorial-03.jpg'))] },
	{
		reverse: true,
		tiles: [heroVideo('reel-editorial.mp4', 'reel-editorial.jpg'), heroImage(photo('editorial-02.jpg')), heroImage(bunny('strip-boudoir-02.jpg'))]
	},
	{ tiles: [heroVideo('signature-mvp.mp4', 'signature-mvp.jpg'), heroImage(photo('editorial-06.jpg')), heroImage(photo('editorial-08.jpg'))] },
	{
		reverse: true,
		tiles: [heroImage(photo('editorial-05.jpg')), heroImage(bunny('strip-boudoir-03.jpg')), heroImage(photo('editorial-07-wide.jpg'))]
	}
];

/** Section videos further down the homepage. Cinematic is 18+. */
export const SECTION_VIDEOS = {
	/** "Editorial Energy" card: feather-wings clip, no nudity. */
	editorial: {
		src: `${BUNNY_PHOTOS}/reel-editorial.mp4`,
		poster: `${BUNNY_PHOTOS}/reel-editorial.jpg`
	},
	/** "Luxury Detail" card: white robe clip, no nudity. */
	luxury: {
		src: `${BUNNY_PHOTOS}/reel-luxury.mp4`,
		poster: `${BUNNY_PHOTOS}/reel-luxury.jpg`
	},
	cinematic: clip('zc25xe'),
	/** "A session that feels like cinema": MVP Media branded clip, no nudity. */
	signature: {
		src: `${BUNNY_PHOTOS}/signature-mvp.mp4`,
		poster: `${BUNNY_PHOTOS}/signature-mvp.jpg`
	}
};

/** November 2026 portfolio stills from Bunny storage. */
const PORTFOLIO_2026_11 = 'portfolio-2026-11';
const originalStill = (folder: 'regular' | 'nsfw', file: string) =>
	photo(`${PORTFOLIO_2026_11}/original/${folder}/${file}`);
const regularStill = (id: string) => originalStill('regular', `${id}.jpg`);

/** Legacy boudoir set reserved for the NSFW gallery. */
const NSFW_BOUDOIR_PHOTOS = [
	'boudoir-01.jpg',
	'boudoir-02.jpg',
	'boudoir-05.jpg',
	'boudoir-06.jpg',
	'boudoir-07.jpg',
	'boudoir-08.jpg',
	'boudoir-09.jpg'
].map((file) => photo(file)).concat(regularStill('regular-24'));

/** November lingerie, bodysuits, and bridal looks. */
const SAFE_BOUDOIR_PHOTOS = [
	'regular-06',
	'regular-13',
	'regular-14',
	'regular-15',
	'regular-16',
	'regular-17',
	'regular-18',
	'regular-19',
	'regular-20',
	'regular-22',
	'regular-23',
	'regular-30',
	'regular-34',
	'regular-35'
].map(regularStill);

/** Styled bodysuit and bridal fantasy editorials. */
const SAFE_EDITORIAL_PHOTOS = ['regular-03', 'regular-04', 'regular-25'].map(regularStill);

// Artistic Nude requires visible nudity. Covered or implied frames go in NSFW Boudoir.
const ARTISTIC_NUDE_STILL_NUMBERS = new Set([2, 3, 4, 9, 10, 13, 14, 15, 16, 17, 23, 25, 26, 27, 28, 32, 33, 34]);
const NOVEMBER_NSFW_STILLS = Array.from({ length: 35 }, (_, index) => ({
	number: index + 1,
	image: originalStill('nsfw', `nsfw-${String(index + 1).padStart(2, '0')}.jpg`)
}));

const IMPLIED_NUDE_PHOTOS = [
	...['artistic-nude-01.jpg', '5B1A4081.JPG', '5B1A4143.JPG', '5B1A4145.JPG', '20261130-nsfw-artistic-nude.jpg'].map((file) => photo(file)),
	...['regular-05', 'regular-07', 'regular-21', 'regular-29', 'regular-32', 'regular-33'].map(regularStill),
	...NOVEMBER_NSFW_STILLS.filter(({ number }) => !ARTISTIC_NUDE_STILL_NUMBERS.has(number)).map(({ image }) => image)
];

export const PORTFOLIO_PHOTOS = {
	boudoir: [...NSFW_BOUDOIR_PHOTOS, photo('20261130-nsfw-boudoir-wide.jpg'), ...IMPLIED_NUDE_PHOTOS, photo('20261201-5b1a4152.jpg'), photo('20261201-5b1a4147.jpg'), photo('20261201-5b1a0670.jpg'), photo('20261201-5b1a0664.jpg'), photo('20261201-5b1a0663.jpg'), photo('20261201-5b1a0273.jpg'), photo('20261201-5b1a0272.jpg')],
	artisticNude: [
		photo('IMG_1982.JPG'),
		...NOVEMBER_NSFW_STILLS.filter(({ number }) => ARTISTIC_NUDE_STILL_NUMBERS.has(number)).map(({ image }) => image),
		...['boudoir-03.jpg', 'boudoir-04.jpg', '20261130-nsfw-body-paint.jpg'].map((file) => photo(file)),
		photo('20261201-5b1a4154.jpg'), photo('20261201-5b1a4150.jpg'), photo('20261201-5b1a0267.jpg'), photo('20261201-5b1a0264.jpg')
	],
	// Files ending in -wide.jpg are landscape and take two columns in the gallery.
	// Editorial Portrait is shown without an 18+ gate, so it only takes photos with no nudity.
	// The original eight stay first. The November boudoir-style editorials follow them.
	editorial: [
		...[
			'editorial-01-wide.jpg',
			'editorial-02.jpg',
			'editorial-03.jpg',
			'editorial-05.jpg',
			'editorial-04-wide.jpg',
			'editorial-06.jpg',
			'editorial-07-wide.jpg',
			'editorial-08.jpg'
		].map((file) => photo(file)),
		...SAFE_EDITORIAL_PHOTOS
	],
	bodyPaint: [
		'bodypaint-01.jpg',
		'bodypaint-02-wide.jpg',
		'bodypaint-03.jpg',
		'bodypaint-04.jpg',
		'bodypaint-05.jpg',
		'uv-bodypaint-dsc05428.jpg',
		'uv-bodypaint-dsc05437.jpg',
		'uv-bodypaint-dsc05448.jpg',
		'uv-bodypaint-dsc05449.jpg',
		'uv-bodypaint-dsc05462.jpg',
		'uv-bodypaint-dsc05472.jpg',
		'uv-bodypaint-img_2542.jpeg',
		'uv-bodypaint-img_2544.jpeg',
		'uv-bodypaint-img_2545.jpg',
		'uv-bodypaint-img_2547.jpg',
		'uv-bodypaint-img_2567.jpeg',
		'uv-bodypaint-img_2571.jpeg',
		'uv-bodypaint-img_2642.jpeg',
		'uv-bodypaint-img_2644.jpeg',
		'uv-bodypaint-img_2645.jpeg',
		'uv-bodypaint-img_2647.jpeg',
		'uv-bodypaint-img_2855.jpg',
		'uv-bodypaint-img_2856.jpg',
		'uv-bodypaint-img_2858.jpg',
		'uv-bodypaint-img_2860.jpg',
		'uv-bodypaint-img_2862.jpg',
		'uv-bodypaint-img_3599.jpeg',
		'uv-bodypaint-img_3606.jpeg',
		'uv-bodypaint-img_3658.jpeg',
		'uv-bodypaint-img_5836.jpeg',
		'20261201-img_3505.jpeg',
		'20261201-img_3501.jpeg',
		'20261201-img_5726.jpg',
		'20261201-dsc05483.jpg',
		'20261201-dsc05479.jpg',
		'20261201-dsc05229.jpg',
		'20261201-dsc05125.jpg',
		'20261201-dsc05117.jpg',
		'20261201-dsc05109.jpg',
		'20261201-dsc05104.jpg',
	].map((file) => photo(file))
};

/**
 * NSFW-off Boudoir gallery.
 */
export const SAFE_BOUDOIR_GALLERIES: { id: string; title: string; description: string; photos: string[] }[] = [
	{
		id: 'boudoir',
		title: 'Boudoir',
		description: 'Lingerie, bodysuits, and bridal looks.',
		photos: [...SAFE_BOUDOIR_PHOTOS, photo('20261130-sfw-boudoir.jpg'), photo('20261201-5b1a0813.jpg'), photo('20261201-5b1a0809.jpg')]
	}
];

/**
 * Each mode has its own photo list. PG-13 selections have covered nipples and genitals.
 * Covered body jewelry is included in the PG-13 body-art collection.
 */
export const SAFE_GALLERY_PHOTOS = {
	boudoir: SAFE_BOUDOIR_GALLERIES[0].photos,
	'artistic-nude': [photo('20261130-sfw-artistic-nude.jpg')],
	'body-paint': [photo('20261130-sfw-body-paint.jpg')],
	'editorial-portrait': PORTFOLIO_PHOTOS.editorial
};

export const NSFW_EDITORIAL_PHOTOS = [
	...PORTFOLIO_PHOTOS.editorial,
	photo('20261130-nsfw-editorial.jpg'),
	photo('20261201-5b1a1044.jpg'), photo('20261201-5b1a1038.jpg'), photo('20261201-5b1a1036.jpg')
];

/**
 * Which photo in each portfolio is its cover (homepage category card, Portfolio page, landing page
 * hero), counted from 1 like the gallery. Categories not listed use their first photo.
 */
const COVER_NUMBER: Record<string, number> = {
	'artistic-nude': 2
};

/** The cover photo for a landing page or gallery slug. */
export const coverForSlug = (slug: string): string | undefined => {
	const photos = photosForSlug(slug);
	return photos[(COVER_NUMBER[slug] ?? 1) - 1] ?? photos[0];
};

/** Real photos for a landing page or gallery slug, if any have been uploaded. */
export const photosForSlug = (slug: string): string[] =>
	({
		boudoir: PORTFOLIO_PHOTOS.boudoir,
		'artistic-nude': PORTFOLIO_PHOTOS.artisticNude,
		'body-paint': PORTFOLIO_PHOTOS.bodyPaint,
		'editorial-portrait': PORTFOLIO_PHOTOS.editorial
	})[slug] ?? [];

/**
 * Video beside "From consultation to delivery" on the homepage (vertical 9:16 clip). Host these on
 * an adult-friendly CDN (Bunny.net storage) and paste the https URLs here; until mp4 is set, the
 * section keeps its photo. mature: true plays it only in Explicit mode (PG-13 mode shows SAFE_MEDIA.process).
 */
export const PROCESS_VIDEO = {
	// Converted from the original iPhone clip (IMG_3581, HEVC HDR) so it plays in every browser.
	mp4: 'https://boudoir123mvp.b-cdn.net/process-body-paint.mp4',
	webm: 'https://boudoir123mvp.b-cdn.net/process-body-paint.webm',
	poster: 'https://boudoir123mvp.b-cdn.net/process-body-paint-poster.jpg',
	mature: true
};
