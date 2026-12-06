import { Badge } from "@/components/ui/badge";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  type OrderStatus,
  type PaymentStatus,
} from "@/types";
import { cn } from "@/lib/utils";

const paymentVariant: Record<PaymentStatus, "secondary" | "warning" | "success" | "danger"> = {
  UNPAID: "secondary",
  PROOF_SUBMITTED: "warning",
  UNDER_REVIEW: "warning",
  PAID: "success",
  REJECTED: "danger",
  EXPIRED: "danger",
  REFUNDED: "secondary",
};

const orderVariant: Record<OrderStatus, "secondary" | "warning" | "success" | "default" | "dark" | "danger"> = {
  AWAITING_PAYMENT: "warning",
  PAYMENT_VERIFICATION: "warning",
  PAYMENT_CONFIRMED: "success",
  PREPARING: "default",
  READY_FOR_PICKUP: "dark",
  COMPLETED: "success",
  CANCELLED: "danger",
};

export function PaymentBadge({ status, className }: { status: PaymentStatus; className?: string }) {
  return (
    <Badge variant={paymentVariant[status]} className={cn("text-[10px] uppercase tracking-wide", className)}>
      {PAYMENT_STATUS_LABELS[status]}
    </Badge>
  );
}

export function OrderBadge({ status, className }: { status: OrderStatus; className?: string }) {
  return (
    <Badge variant={orderVariant[status]} className={cn("text-[10px] uppercase tracking-wide", className)}>
      {ORDER_STATUS_LABELS[status]}
    </Badge>
  );
}
