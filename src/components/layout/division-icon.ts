import { Droplets, Factory, Wind, type LucideIcon } from "lucide-react";
import type { DivisionId } from "@/lib/catalog/divisions";

export const DIVISION_ICON: Record<DivisionId, LucideIcon> = { air: Wind, water: Droplets, industrial: Factory };
