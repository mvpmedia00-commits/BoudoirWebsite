import { sectionImages, sectionSrcs, slotSrc } from '../lib/siteImages';

/** Named stills. Edited in src/content/images.json. */
export const SITE_MEDIA = {
	one: slotSrc('site-photos', 'one'),
	two: slotSrc('site-photos', 'two'),
	three: slotSrc('site-photos', 'three'),
	four: slotSrc('site-photos', 'four'),
	five: slotSrc('site-photos', 'five'),
	about: slotSrc('site-photos', 'about')
};

/**
 * Portfolio photos uploaded to bunny.net storage. Camera JPGs are large, so each link asks for a
 * resized copy with ?width=; that takes effect once Bunny Optimizer is enabled on the pull zone
 * (otherwise Bunny ignores it and sends the original).
 */
const BUNNY_PHOTOS = 'https://boudoir123mvp.b-cdn.net';
/** Bunny storage pull zone that holds uploaded photos and homepage videos. */
export const BUNNY_STORAGE_ORIGIN = BUNNY_PHOTOS;
export const INTRO_VIDEO = `${BUNNY_PHOTOS}/mvp-media-intro-web-v2-20261212.mp4`;
export const FEATURED_REEL_VIDEO = `${BUNNY_PHOTOS}/boudoir-sfw-reel-web-v2-20261212.mp4`;
const photo = (file: string, width = 1200) => `${BUNNY_PHOTOS}/${file}?width=${width}`;

/**
 * Homepage videos on Bunny storage: short muted loops made from the original clips (480px wide for
 * the hero wall, 720px for the larger section videos), each with a first-frame poster. Upload
 * hero-<code>.mp4 and hero-<code>.jpg to the root of the storage zone.
 */
type Clip = { src: string; poster: string };
const clip = (code: string): Clip => {
	const source = code === 'nejhyj' ? 'hero-nejhyj-web-v3-20261212.mp4' : `hero-${code}.mp4`;
	const posters: Record<string, string> = {
		nejhyj: 'hero-nejhyj.JPEG',
		'4635-web-lite': 'hero-4635-web-web-v2-20261212.webp'
	};
	const poster = posters[code] ?? `hero-${code.replace(/-lite$/, '')}.jpg`;
	return { src: `${BUNNY_PHOTOS}/${source}`, poster: `${BUNNY_PHOTOS}/${poster}` };
};

/** Hero wall: four scrolling columns; reverse columns scroll upward. All clips are 18+. */
export const HERO_COLUMNS: { reverse?: boolean; clips: Clip[] }[] = [
	{ clips: ['lj5m91', 'b0ucez', 'ja5w2s', 'nheho7'].map(clip) },
	{ reverse: true, clips: ['xclx4p', 'ufc7db-v2', 'mlpgmf', '4646-web'].map(clip) },
	{ clips: ['359-lite', '4635-web-lite', 'rilxzp', 'enob5b'].map(clip) },
	{ reverse: true, clips: ['nqtvab', 'nejhyj', '4669-web', 'wac5uk'].map(clip) }
];

/** One image or short muted video in the scrolling strips on the Films and Portfolio pages. */
/** mature: shown only in Explicit mode. */
export type StripItem = { kind: 'image' | 'video'; src: string; poster?: string; mature?: boolean };

const stripItems = (section: Parameters<typeof sectionImages>[0]): StripItem[] => sectionImages(section).map((item) => ({
	kind: item.kind === 'video' ? 'video' : 'image',
	src: item.src,
	...(item.poster ? { poster: item.poster } : {}),
	...(item.mature ? { mature: true } : {})
}));

/** Homepage "Art Direction" moodboard: three different sets. The blacklight one has nudity. */
export const ART_DIRECTION = {
	feathers: photo('editorial-07-wide.jpg'),
	blacklight: photo('bodypaint-03.jpg'),
	crown: photo('editorial-06.jpg')
};

/** Default scrolling strip. Edited in src/content/images.json. */
export const STRIP_MEDIA = stripItems('featured-strip');

/** Strips below their respective sections on /films. Edited in src/content/images.json. */
export const BOUDOIR_FILM_STRIP = stripItems('boudoir-film-strip');
export const ARTISTIC_FILM_STRIP = stripItems('artistic-film-strip');

/**
 * PG-13 versions (Explicit switch off). Only photos and clips checked to contain no nudity belong here.
 * 18+ media without a stand-in shows an ExplicitLock card instead.
 */
const bunny = (file: string) => `${BUNNY_PHOTOS}/${file}`;
export const SAFE_MEDIA = {
	boudoirCover: slotSrc('safe-standins', 'boudoirCover'),
	cinematic: slotSrc('safe-standins', 'cinematic'),
	process: slotSrc('safe-standins', 'process')
};

export type HeroTile = { kind: 'video' | 'image'; src: string; poster?: string };
const heroVideo = (file: string, poster: string): HeroTile => ({ kind: 'video', src: bunny(file), poster: bunny(poster) });
const heroSlot = (id: string): HeroTile => ({ kind: 'image', src: slotSrc('safe-hero', id) });

/** Rolling hero in PG-13 mode. The stills are edited in src/content/images.json; the clips stay here. */
export const SAFE_HERO_COLUMNS: { reverse?: boolean; tiles: HeroTile[] }[] = [
	{ tiles: [heroVideo('reel-luxury.mp4', 'reel-luxury.jpg'), heroSlot('c1a'), heroSlot('c1b')] },
	{
		reverse: true,
		tiles: [heroVideo('reel-editorial.mp4', 'reel-editorial.jpg'), heroSlot('c2a'), heroSlot('c2b')]
	},
	{ tiles: [heroVideo('signature-mvp.mp4', 'signature-mvp.jpg'), heroSlot('c3a'), heroSlot('c3b')] },
	{
		reverse: true,
		tiles: [heroSlot('c4a'), heroSlot('c4b'), heroSlot('c4c')]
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
	/** "A session that feels like cinema": 10-second cinematic session clip with no nudity, not the branded MVP logo clip. */
	signature: {
		src: `${BUNNY_PHOTOS}/experience-bg.mp4`,
		poster: `${BUNNY_PHOTOS}/experience-bg-poster.jpg`
	}
};

/** Gallery stills. Edited in src/content/images.json. Wide files (the name contains "-wide") span two columns. */
export const PORTFOLIO_PHOTOS = {
	boudoir: sectionSrcs('gallery-boudoir-explicit'),
	artisticNude: sectionSrcs('gallery-artistic-nude-explicit'),
	editorial: sectionSrcs('gallery-editorial-safe'),
	bodyPaint: sectionSrcs('gallery-body-paint-explicit')
};

/**
 * NSFW-off Boudoir gallery.
 */
export const SAFE_BOUDOIR_GALLERIES: { id: string; title: string; description: string; photos: string[] }[] = [
	{
		id: 'boudoir',
		title: 'Boudoir',
		description: 'Lingerie, bodysuits, and bridal looks.',
		photos: sectionSrcs('gallery-boudoir-safe')
	}
];

/**
 * Each mode has its own photo list. PG-13 selections have covered nipples and genitals.
 * Covered body jewelry is included in the PG-13 body-art collection.
 */
export const SAFE_GALLERY_PHOTOS = {
	boudoir: SAFE_BOUDOIR_GALLERIES[0].photos,
	'artistic-nude': sectionSrcs('gallery-artistic-nude-safe'),
	'body-paint': sectionSrcs('gallery-body-paint-safe'),
	'editorial-portrait': PORTFOLIO_PHOTOS.editorial
};

export const NSFW_EDITORIAL_PHOTOS = sectionSrcs('gallery-editorial-explicit');

/** The first photo in each portfolio serves as its cover. */
export const coverForSlug = (slug: string): string | undefined => photosForSlug(slug)[0];

/** Real photos for a landing page or gallery slug, if any have been uploaded. */
export const photosForSlug = (slug: string): string[] =>
	({
		boudoir: PORTFOLIO_PHOTOS.boudoir,
		'artistic-nude': PORTFOLIO_PHOTOS.artisticNude,
		'body-paint': PORTFOLIO_PHOTOS.bodyPaint,
		'editorial-portrait': PORTFOLIO_PHOTOS.editorial
	})[slug] ?? [];

/** Vertical body-paint session film for 18+ use. */
export const PROCESS_VIDEO = {
	// Converted from the original iPhone clip (IMG_3581, HEVC HDR) so it plays in every browser.
	mp4: 'https://boudoir123mvp.b-cdn.net/process-body-paint.mp4',
	webm: 'https://boudoir123mvp.b-cdn.net/process-body-paint.webm',
	poster: 'https://boudoir123mvp.b-cdn.net/process-body-paint-poster.jpg',
	mature: true
};
