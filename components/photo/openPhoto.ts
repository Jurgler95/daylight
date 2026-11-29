import { router } from 'expo-router';

import { isPhotoName } from '@/lib/photos/store';

/** Opens a photo full screen; with the entry's other photos given, the viewer swipes through all of them. */
export function openPhoto(name: string, photos: readonly string[] = [name]) {
  const all = photos.includes(name) ? photos : [name];
  router.push({ pathname: '/photo/[name]', params: all.length > 1 ? { name, all: all.join(',') } : { name } });
}

/** The photos named in the route: the one tapped and, when given, the entry's others to swipe through. */
export function viewerPhotos(name: string | undefined, all: string | undefined): string[] {
  if (!name || !isPhotoName(name)) return [];
  const list = (all ?? '').split(',').filter(isPhotoName);
  return list.includes(name) ? list : [name];
}
