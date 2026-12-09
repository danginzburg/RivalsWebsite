/** Limits for images in articles, shared by the editor and the upload route. */
export const ARTICLE_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const

/** Matches the article-media bucket's file_size_limit. */
export const MAX_ARTICLE_IMAGE_BYTES = 5 * 1024 * 1024

/** Photos are shrunk to this on the long side before upload (2x the widest display). */
export const ARTICLE_IMAGE_MAX_DIMENSION = 1600
