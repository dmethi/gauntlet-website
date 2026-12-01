import React from 'react';
import { badgeVariants } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export const DerbyBadge = ({ text }: { text: string }) => {
  return (
    <span className={cn(badgeVariants({ variant: 'secondary' }), 'text-xxs font-geizer tracking-wide')}>🏁 {text}</span>
  );
};
