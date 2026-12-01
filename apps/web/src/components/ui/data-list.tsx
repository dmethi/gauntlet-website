import type { ComponentPropsWithoutRef, ElementRef, HTMLAttributes } from 'react';
import { forwardRef } from 'react';

import { cn } from '@/lib/utils';

const DataList = forwardRef<ElementRef<'ol'>, ComponentPropsWithoutRef<'ol'>>(({ className, ...props }, ref) => (
  <ol ref={ref} className={cn('divide-y divide-border/80 border-y border-border/80', className)} {...props} />
));
DataList.displayName = 'DataList';

interface DataListItemProps extends ComponentPropsWithoutRef<'li'> {
  interactive?: boolean;
}

const DataListItem = forwardRef<ElementRef<'li'>, DataListItemProps>(
  ({ className, interactive = false, ...props }, ref) => (
    <li
      ref={ref}
      data-interactive={interactive || undefined}
      className={cn(
        'relative py-3.5 transition-colors duration-150 ease-out data-[interactive=true]:cursor-pointer data-[interactive=true]:active:bg-muted/50 sm:px-4 sm:py-4',
        className,
      )}
      {...props}
    />
  ),
);
DataListItem.displayName = 'DataListItem';

const DataListHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('flex min-w-0 items-start justify-between gap-3', className)} {...props} />
));
DataListHeader.displayName = 'DataListHeader';

const DataListTitle = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('min-w-0 font-semibold leading-tight', className)} {...props} />
));
DataListTitle.displayName = 'DataListTitle';

const DataListDescription = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('mt-1 text-xs leading-relaxed text-muted-foreground', className)} {...props} />
  ),
);
DataListDescription.displayName = 'DataListDescription';

const DataListMetrics = forwardRef<ElementRef<'dl'>, ComponentPropsWithoutRef<'dl'>>(({ className, ...props }, ref) => (
  <dl ref={ref} className={cn('mt-2.5 grid grid-cols-3 gap-x-4 gap-y-2', className)} {...props} />
));
DataListMetrics.displayName = 'DataListMetrics';

const DataListMetric = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('min-w-0', className)} {...props} />
));
DataListMetric.displayName = 'DataListMetric';

const DataListMetricLabel = forwardRef<HTMLElement, HTMLAttributes<HTMLElement>>(({ className, ...props }, ref) => (
  <dt
    ref={ref}
    className={cn('text-xs font-semibold uppercase leading-none tracking-[0.06em] text-muted-foreground', className)}
    {...props}
  />
));
DataListMetricLabel.displayName = 'DataListMetricLabel';

const DataListMetricValue = forwardRef<HTMLElement, HTMLAttributes<HTMLElement>>(({ className, ...props }, ref) => (
  <dd ref={ref} className={cn('mt-0.5 text-sm font-semibold tabular-nums', className)} {...props} />
));
DataListMetricValue.displayName = 'DataListMetricValue';

export {
  DataList,
  DataListItem,
  DataListHeader,
  DataListTitle,
  DataListDescription,
  DataListMetrics,
  DataListMetric,
  DataListMetricLabel,
  DataListMetricValue,
};
