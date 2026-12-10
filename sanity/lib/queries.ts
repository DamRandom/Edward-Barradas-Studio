import { groq } from 'next-sanity'

const imageFields = `{
  asset,
  hotspot,
  crop,
  "url": asset->url,
  "width": asset->metadata.dimensions.width,
  "height": asset->metadata.dimensions.height,
  "aspectRatio": asset->metadata.dimensions.aspectRatio,
  "lqip": asset->metadata.lqip
}`

const collectionFields = `
  _id,
  name,
  publishedAt,
  "src": coverImage.asset->url,
  "coverImage": coverImage ${imageFields},
  "photos": photos[] {
    _key,
    "url": image.asset->url,
    "image": image ${imageFields},
    date,
    tags
  }
`

export const recentTwoCollectionsQuery = groq`*[_type == "collection" && lower(name) != "my choice"] | order(coalesce(publishedAt, _createdAt) desc)[0...2] {
  ${collectionFields}
}`

export const myChoiceQuery = groq`*[_type == "collection" && lower(name) == "my choice"][0] {
  ${collectionFields}
}`

export const recentCollectionsQuery = groq`*[_type == "collection"] | order(coalesce(publishedAt, _createdAt) desc)[0...3] {
  ${collectionFields}
}`

export const allCollectionsQuery = groq`*[_type == "collection"] | order(coalesce(publishedAt, _createdAt) desc) {
  ${collectionFields}
}`

export const siteSettingsQuery = groq`*[_type == "siteSettings"][0] {
  "heroImage": heroImage ${imageFields},
  "aboutPortrait": aboutPortrait ${imageFields},
  "aboutBackground": aboutBackground ${imageFields}
}`

export const instagramPostsQuery = groq`*[_type == "instagramPost" && isActive == true] | order(publishedAt desc)[0...8] {
  _id,
  "image": image ${imageFields},
  url
}`
