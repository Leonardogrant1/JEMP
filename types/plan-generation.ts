import type { EquipmentTier } from '@/lib/equipment-tiers';
import { CategoryI18n } from "@/constants/category-labels";
import { Ionicons } from "@expo/vector-icons";

export type Phase = 'environment' | 'equipment' | 'equipment-env' | 'goals' | 'sprint-context' | 'body' | 'schedule' | 'schedule-detail' | 'weekly';

export interface EnvItem { id: string; slug: string; icon: keyof typeof Ionicons.glyphMap; name_i18n: Record<string, string> | null; description_i18n: Record<string, string> | null }
export interface EquipmentItem {
    id: string; slug: string; name_i18n: Record<string, string> | null; hint_i18n?: Record<string, string> | null; tier?: EquipmentTier;
}
export interface AmbiguousItem { id: string; slug: string; name_i18n: Record<string, string> | null; compatibleEnvIds: string[] }
export interface CategoryItem { id: string; slug: string; label: string; name_i18n: CategoryI18n }

