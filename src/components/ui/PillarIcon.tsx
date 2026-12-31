import { BookOpen, Briefcase, HeartPulse, Rocket, Users, Wallet } from 'lucide-react';
import type { PillarMeta } from '@/lib/pillars';

interface PillarIconProps {
  icon: PillarMeta['icon'];
  className?: string;
  color?: string;
}

export function PillarIcon({ icon, className = 'h-4 w-4', color }: PillarIconProps) {
  const style = color ? { color } : undefined;

  switch (icon) {
    case 'heart-pulse':
      return <HeartPulse className={className} style={style} aria-hidden="true" />;
    case 'briefcase':
      return <Briefcase className={className} style={style} aria-hidden="true" />;
    case 'book-open':
      return <BookOpen className={className} style={style} aria-hidden="true" />;
    case 'wallet':
      return <Wallet className={className} style={style} aria-hidden="true" />;
    case 'users':
      return <Users className={className} style={style} aria-hidden="true" />;
    case 'rocket':
      return <Rocket className={className} style={style} aria-hidden="true" />;
  }
}
