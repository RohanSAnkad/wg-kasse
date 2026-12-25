import {
  KeyRound,
  Package,
  ShoppingBasket,
  SprayCan,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { Category } from '../api';
import { categoryColor } from '../colors';

const icons: Record<Category, LucideIcon> = {
  groceries: ShoppingBasket,
  household: SprayCan,
  rent: KeyRound,
  utilities: Zap,
  internet: Wifi,
  other: Package,
};

export function CategoryIcon({ category }: { category: Category }) {
  const Icon = icons[category];
  return (
    <span className="category-icon" style={{ background: categoryColor[category] }}>
      <Icon size={20} aria-hidden="true" />
    </span>
  );
}
