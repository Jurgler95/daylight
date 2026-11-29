import { activityLabel, type Catalog } from '@/lib/catalog/catalog';
import type { IconName } from '@/lib/icons';

/** How the insight cards name and draw an activity; built from the catalog on the screen. */
export interface ActivityNames {
  label: (id: number) => string;
  icon: (id: number) => IconName;
}

/** Names and icons of the activities straight from the catalog. */
export function activityNames(catalog: Catalog): ActivityNames {
  return {
    label: (id) => activityLabel(catalog, id),
    icon: (id) => (catalog.activityById.get(id)?.icon ?? 'tag-outline') as IconName,
  };
}

export interface GroupActivities {
  id: number;
  name: string;
  /** In display order. */
  activityIds: number[];
}
