import type { TemplateItem, TemplateStatus } from '@/db/repositories/templates';

export interface TemplateSelection {
  /** What the template can still add. */
  open: TemplateItem[];
  /** Chosen from the start. */
  preselected: TemplateItem[];
  /** What "select all" takes. */
  selectable: TemplateItem[];
}

/**
 * Which activities of a template start out chosen: the free ones, not what another group already has
 * (that would make a second one of the same name) and not what was archived one by one. Nothing at all
 * once the group on offer has activities of any name, archived ones too: what is missing there was left
 * out, renamed or merged on purpose. "Select all" takes the free ones, and everything only when there are none.
 */
export function templateSelection({ added, items }: Pick<TemplateStatus, 'added' | 'items'>): TemplateSelection {
  const open = items.filter((item) => item.state !== 'present');
  const free = open.filter((item) => item.state === 'free');
  return { open, preselected: added ? [] : free, selectable: free.length > 0 ? free : open };
}
