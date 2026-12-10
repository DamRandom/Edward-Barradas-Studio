import { createClient } from 'next-sanity'

import { apiVersion, dataset, projectId } from '../env'

export const client = createClient({
  projectId,
  dataset,
  apiVersion,
  // Keep useCdn: false for Next.js Data Cache / webhook on-demand revalidation
  // so revalidation fetches always receive freshly published content.
  // Visitor traffic is served from Next.js cache rather than hitting Sanity directly.
  useCdn: false,
  perspective: 'published',
})
