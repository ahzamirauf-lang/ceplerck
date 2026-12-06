import type { PublicOverview } from "@/types";

export interface PublicOverviewDTO {
  product: {
    name: string;
    description: string;
    price: number;
    imageUrl: string;
    isActive: boolean;
  };
  session: {
    sessionDate: string;
    maxQuantity: number;
    minQuantity: number;
    reservedQuantity: number;
    pickupStart: string;
    pickupEnd: string;
    pickupLocation: string;
    pickupFloor: string;
    pickupNotes: string;
  } | null;
  stats: {
    ordersReceived: number;
    packagesReserved: number;
    remaining: number;
    maxQuantity: number;
    isOpen: boolean;
    closedReason: string | null;
  };
  paymentAvailable: boolean;
  maxProofSizeMb: number;
  mode: "local" | "supabase";
  serverTime: string;
}

export function toPublicDTO(overview: PublicOverview): PublicOverviewDTO {
  return {
    product: {
      name: overview.product.name,
      description: overview.product.description,
      price: overview.product.price,
      imageUrl: overview.product.imageUrl,
      isActive: overview.product.isActive,
    },
    session: overview.session
      ? {
          sessionDate: overview.session.sessionDate,
          maxQuantity: overview.session.maxQuantity,
          minQuantity: overview.session.minQuantity,
          reservedQuantity: overview.session.reservedQuantity,
          pickupStart: overview.session.pickupStart,
          pickupEnd: overview.session.pickupEnd,
          pickupLocation: overview.session.pickupLocation,
          pickupFloor: overview.session.pickupFloor,
          pickupNotes: overview.session.pickupNotes,
        }
      : null,
    stats: overview.stats,
    paymentAvailable: Boolean(overview.paymentConfig.qrisImageUrl),
    maxProofSizeMb: overview.settings.maxProofSizeMb,
    mode: overview.mode,
    serverTime: new Date().toISOString(),
  };
}
